import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/button-link";
import { Empty } from "@/components/empty";
import { getNotificationInbox } from "./actions";
import { NotificationInbox } from "./inbox";

export default async function NotificationsPage({searchParams}:{searchParams:Promise<{page?:string|string[]}>}) {
  const {page="1"}=await searchParams;
  if(typeof page!=="string"||!/^[1-9][0-9]{0,2}$/.test(page))notFound();
  const t=await getTranslations("notificationUi"),data=await getNotificationInbox(Number(page));
  return <div className="space-y-6">
    <PageHeader title={t("title")} subtitle={t("purpose")}>
      <ButtonLink href="/app/notifications/preferences" variant="outline">{t("preferences")}</ButtonLink>
    </PageHeader>
    {data.items.length?<NotificationInbox items={data.items}/>:<Empty><p>{t("empty")}</p><ButtonLink className="mt-3" href="/app/notifications/preferences" variant="outline">{t("preferences")}</ButtonLink></Empty>}
    {(Number(page)>1||data.hasMore)&&<nav className="flex justify-between">
      {Number(page)>1?<ButtonLink href={`/app/notifications?page=${Number(page)-1}`} variant="outline">{t("previous")}</ButtonLink>:<span/>}
      {data.hasMore&&<ButtonLink href={`/app/notifications?page=${Number(page)+1}`} variant="outline">{t("next")}</ButtonLink>}
    </nav>}
  </div>;
}
