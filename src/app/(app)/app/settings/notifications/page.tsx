import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/button-link";
import { notificationChannelSettings,notificationDeliveryHistory } from "./actions";
import { NotificationChannels } from "./channel-form";
export default async function NotificationSettingsPage(){
 const initial=await notificationChannelSettings(),history=await notificationDeliveryHistory(),t=await getTranslations("notificationUi");
 return <div className="space-y-6"><PageHeader title={t("channelSettings")} subtitle={t("channelsPurpose")}><ButtonLink href="/app/notifications/preferences" variant="outline">{t("preferences")}</ButtonLink></PageHeader><NotificationChannels initial={initial}/><section className="rounded-xl border border-border p-5 space-y-3"><h2 className="text-lg font-semibold">{t("history")}</h2>{!history?.length?<p className="text-sm text-muted-foreground">{t("noHistory")}</p>:<ul className="divide-y divide-border">{history.map(row=><li key={row.id} className="py-3 text-sm"><span>{t("attempt")} {row.attempt}</span><span className="ms-3">{t("outcome")}: {t(`outcomes.${row.outcome}`)}</span><time className="ms-3 text-muted-foreground" dateTime={row.started_at}>{row.started_at}</time></li>)}</ul>}</section></div>;
}
