import assert from 'node:assert/strict';

// Test infrastructure only. Measure the settled page, not an already-visible
// text node that predates stylesheet/font/ResizeObserver work. Never retry a
// failed steady-state width assertion until it happens to fit.
export async function assertClassEntryHomeLayout(page,{width,textScale,label='class entry Home',timeoutMs=10000}) {
  assert.ok(Number.isFinite(width)&&width>0&&Number.isFinite(textScale)&&textScale>0,'valid layout dimensions required');
  await page.setViewportSize({width,height:960});
  await page.evaluate(scale=>document.documentElement.style.fontSize=(16*scale)+'px',textScale);
  let metrics;
  try {
    await page.waitForFunction(()=>{
      const styles=[...document.querySelectorAll('link[rel~="stylesheet"]')];
      return document.querySelector('link[data-student-forest]')?.sheet
        &&document.querySelector('link[data-amp-responsive-qa="true"]')?.sheet
        &&styles.every(link=>link.sheet)
        &&document.querySelector('.amp-mobile-nav');
    },null,{timeout:timeoutMs});
    metrics=await page.evaluate(async({timeoutMs})=>{
      const snapshot=()=>{
        const nav=document.querySelector('.amp-mobile-nav'),r=nav?.getBoundingClientRect();
        return {viewportWidth:innerWidth,clientWidth:document.documentElement.clientWidth,
          scrollWidth:document.documentElement.scrollWidth,rootFontPx:parseFloat(getComputedStyle(document.documentElement).fontSize),
          fontsStatus:document.fonts.status,navLayout:nav?.dataset.layout??null,
          navWidth:r?Math.round(r.width*100)/100:0,navHeight:r?Math.round(r.height*100)/100:0};
      };
      let frame,timer,disposed=false;
      try {
        return await Promise.race([
          (async()=>{
            await document.fonts.ready;
            if(disposed)return;
            return await new Promise(resolve=>{
              let previous,stable=0;
              const measure=()=>{
                if(disposed)return;
                const value=snapshot(),key=JSON.stringify(value);
                stable=key===previous?stable+1:1;previous=key;
                if(stable>=3&&value.fontsStatus==='loaded')resolve(value);
                else frame=requestAnimationFrame(measure);
              };
              frame=requestAnimationFrame(measure);
            });
          })(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('layout_did_not_settle')),timeoutMs);}),
        ]);
      } finally {disposed=true;clearTimeout(timer);cancelAnimationFrame(frame);}
    },{timeoutMs});
    assert.equal(metrics.viewportWidth,width,'requested viewport applied');
    assert.equal(metrics.rootFontPx,16*textScale,'requested text size applied');
    assert.ok(metrics.scrollWidth<=metrics.viewportWidth+1,'stable horizontal overflow');
    return metrics;
  } catch(error) {
    const diagnostics=await page.evaluate(()=>({viewportWidth:innerWidth,clientWidth:document.documentElement.clientWidth,
      scrollWidth:document.documentElement.scrollWidth,rootFontPx:parseFloat(getComputedStyle(document.documentElement).fontSize),
      fontsStatus:document.fonts.status,navLayout:document.querySelector('.amp-mobile-nav')?.dataset.layout??null,
      navWidth:Math.round(document.querySelector('.amp-mobile-nav')?.getBoundingClientRect().width??0),
      navHeight:Math.round(document.querySelector('.amp-mobile-nav')?.getBoundingClientRect().height??0),
      pendingStyles:[...document.querySelectorAll('link[rel~="stylesheet"]')].filter(link=>!link.sheet).length,
      // Geometry and tag names only: never learner names, page text, URLs or tokens.
      overflowing:[...document.body.querySelectorAll('*')].filter(el=>{
        const r=el.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left< -1);
      }).slice(0,8).map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,x:Math.round(r.x),right:Math.round(r.right),width:Math.round(r.width)};})
    })).catch(()=>({unavailable:true}));
    throw new Error(`${label}: ${error.message}; ${JSON.stringify({requestedWidth:width,textScale,...diagnostics})}`,{cause:error});
  }
}
