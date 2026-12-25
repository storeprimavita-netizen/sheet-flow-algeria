import {randomBytes,randomUUID} from "node:crypto";
import {afterEach,expect,test,vi} from "vitest";
import {openTrackingSecrets,sealTrackingSecrets} from "./tracking-credentials";
vi.mock("server-only",()=>({}));
afterEach(()=>vi.unstubAllEnvs());
test("rotation, tampering and destination binding",()=>{
  vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION","A");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_A",randomBytes(32).toString("hex"));
  const scope={workspaceId:randomUUID(),storeId:randomUUID(),datasetId:"123"};
  const value={accessToken:"fixture-token",testEventCode:"TESTfixture"};
  const first=sealTrackingSecrets(scope,value);
  expect(first.secret).not.toContain("fixture");
  vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION","B");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_B",randomBytes(32).toString("hex"));
  expect(openTrackingSecrets(scope,first.version,first.secret)).toEqual(value);
  expect(sealTrackingSecrets(scope,value).version).toBe("B");
  for(const other of [{workspaceId:randomUUID()},{storeId:randomUUID()},{datasetId:"124"}]){
    expect(()=>openTrackingSecrets({...scope,...other},"A",first.secret)).toThrow("Tracking credential unavailable");
  }
  expect(()=>openTrackingSecrets(scope,"B",first.secret)).toThrow("Tracking credential unavailable");
  expect(()=>openTrackingSecrets(scope,"A",JSON.stringify({...JSON.parse(first.secret),data:"AA=="}))).toThrow("Tracking credential unavailable");
});
