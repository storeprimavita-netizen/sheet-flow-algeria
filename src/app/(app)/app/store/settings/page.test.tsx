import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
const mocks=vi.hoisted(()=>({admin:vi.fn(),defaultStore:vi.fn(),client:vi.fn(),query:vi.fn(),equal:vi.fn()}));
vi.mock("../_lib/data",()=>({requireStoreAdmin:mocks.admin,getStore:mocks.defaultStore}));
vi.mock("@/lib/supabase/server",()=>({createClient:mocks.client}));
vi.mock("next-intl/server",()=>({getTranslations:async()=>(key:string)=>key}));
vi.mock("next/navigation",()=>({notFound:()=>{throw Error("NOT_FOUND");}}));
vi.mock("../_components/settings-form",()=>({SettingsForm:({store}:{store:{id:string;name:string}})=><div data-store={store.id}>{store.name}</div>}));
import StoreSettingsPage from "./page";
const workspace=crypto.randomUUID(),store=crypto.randomUUID();
const row={id:store,workspace_id:workspace,name:"Selected synthetic store",slug:"selected",status:"live",settings:{whatsapp:"213550000000"}};
beforeEach(()=>{
  vi.clearAllMocks();
  mocks.admin.mockResolvedValue({workspaceId:workspace});
  const query={select:()=>query,eq:(key:string,value:string)=>{mocks.equal(key,value);return query;},maybeSingle:mocks.query};
  mocks.client.mockResolvedValue({from:()=>query});
  mocks.query.mockResolvedValue({data:row,error:null});
  mocks.defaultStore.mockResolvedValue(row);
});
describe("store contact settings scoped navigation",()=>{
  test("rechecks admin before reading a selected store",async()=>{
    mocks.admin.mockRejectedValue(Error("NOT_FOUND"));
    await expect(StoreSettingsPage({searchParams:Promise.resolve({store})})).rejects.toThrow("NOT_FOUND");
    expect(mocks.client).not.toHaveBeenCalled();
    expect(mocks.defaultStore).not.toHaveBeenCalled();
  });
  test("rejects malformed and repeated store identifiers",async()=>{
    for(const value of ["bad",[store]]) await expect(StoreSettingsPage({searchParams:Promise.resolve({store:value})})).rejects.toThrow("NOT_FOUND");
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("refuses a missing or foreign selected store without silently editing the default store",async()=>{
    mocks.query.mockResolvedValue({data:null,error:null});
    await expect(StoreSettingsPage({searchParams:Promise.resolve({store})})).rejects.toThrow("NOT_FOUND");
    expect(mocks.equal).toHaveBeenCalledWith("workspace_id",workspace);
    expect(mocks.equal).toHaveBeenCalledWith("id",store);
    expect(mocks.defaultStore).not.toHaveBeenCalled();
  });
  test("keeps contact settings and downstream domain/protection links on the selected store",async()=>{
    const html=renderToStaticMarkup(await StoreSettingsPage({searchParams:Promise.resolve({store})}));
    expect(html).toContain(`data-store="${store}"`);
    expect(html).toContain(`/app/store/settings/protection?store=${store}`);
    expect(html).toContain(`/app/store/settings/domains?store=${store}`);
    expect(mocks.defaultStore).not.toHaveBeenCalled();
  });
});
