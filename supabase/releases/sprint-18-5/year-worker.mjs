// Internal scheduler. Inject a server-side RPC client with one transaction per
// request. Deliberately no HTTP handler, environment access or target selector.
function bounds(limit,maxBatches) {
  if (!Number.isInteger(limit) || limit<1 || limit>100 ||
      !Number.isInteger(maxBatches) || maxBatches<1 || maxBatches>20)
    throw new RangeError('invalid_year_worker_bounds');
}

export async function runYearWorker(rpc,{limit=50,maxBatches=8,signal}={}) {
  bounds(limit,maxBatches);
  const totals={batches:0,checked:0,enrolled:0,retries:0};
  for (let n=0;n<maxBatches;n++){
    if (signal?.aborted) return {...totals,status:'stopped'};
    let response;
    try { response=await rpc('service_run_year_enrollment_185',{p_limit:limit}); }
    catch { return {...totals,status:'uncertain'}; }
    const data=response?.data;
    if (response?.error || !['idle','retry','processed'].includes(data?.status) ||
        !Number.isInteger(data.checked) || data.checked<0 || data.checked>limit ||
        !Number.isInteger(data.enrolled) || data.enrolled<0 || data.enrolled>data.checked ||
        typeof data.pending!=='boolean' || (data.status!=='processed' && data.checked!==0))
      return {...totals,status:'uncertain'};
    if (data.status==='idle') return {...totals,status:'idle'};
    if (data.status==='retry') totals.retries++;
    totals.batches++;
    totals.checked+=data.checked;
    totals.enrolled+=data.enrolled;
  }
  return {...totals,status:'bounded'};
}

// Wait after each completed pass so slow requests never accumulate. A failure
// with unknown commit outcome stops this pass. The next pass rediscovers work
// from committed state. Aborting permits the in-flight transaction to settle.
export async function scheduleYearWorker(rpc,{intervalMs=30000,limit=50,maxBatches=8,signal,onTick}={}) {
  bounds(limit,maxBatches);
  if (!Number.isInteger(intervalMs) || intervalMs<1000 || intervalMs>3600000 || !signal)
    throw new RangeError('invalid_year_worker_schedule');
  while (!signal.aborted) {
    const totals=await runYearWorker(rpc,{limit,maxBatches,signal});
    await onTick?.(totals);
    if (signal.aborted) break;
    await new Promise(resolve=>{
      const timer=setTimeout(stop,intervalMs);
      function stop(){
        clearTimeout(timer);
        signal.removeEventListener('abort',stop);
        resolve();
      }
      signal.addEventListener('abort',stop,{once:true});
    });
  }
}
