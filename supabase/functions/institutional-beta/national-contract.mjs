// Kept in parity with the database contract by national-edge.test.mjs.
export const commands = {
  "directory": ["hierarchy","directory",{}],
  "schools": ["hierarchy","scope",{"regionId":"scope","offset":"int"}],
  "delegates": ["hierarchy","master",{"offset":"int"}],
  "createRegion": ["hierarchy","master",{"name":"name","requestId":"uuid"}],
  "linkSchool": ["hierarchy","master",{"schoolId":"uuid","regionId":"uuid","requestId":"uuid"}],
  "delegate": ["hierarchy","master",{"membershipId":"uuid","regionId":"scope","days":"int","requestId":"uuid"}],
  "revoke": ["hierarchy","master",{"delegationId":"uuid","requestId":"uuid"}],
  "publishSnapshot": ["analytics","master",{"year":"year","requestId":"uuid"}],
  "analytics": ["analytics","scope",{"year":"year","regionId":"scope"}],
  "curriculum": ["curriculum","master",{"schoolId":"uuid","releaseId":"uuid"}],
  "control": ["curriculum","master",{"schoolId":"uuid","releaseId":"uuid","revision":"digest","decision":["observe","stage","pause","resume","promote","rollback","allow","remove"],"requestId":"uuid"}],
  "releases": ["curriculum","master",{"offset":"int"}],
  "operations": ["operations","scope",{"regionId":"scope"}],
  "incident": ["operations","scope",{"regionId":"scope","kind":["support","recovery"],"decision":["acknowledge","escalate","resolve"],"revision":"int","requestId":"uuid"}],
  "recordDrill": ["operations","master",{"regionId":"null","passed":"bool","seconds":"int","tables":"int","requestId":"uuid"}]
};
