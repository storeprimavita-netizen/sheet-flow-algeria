import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/button-link";
import { getNotificationPreferences } from "../actions";
import { NotificationPreferences } from "./preferences-form";

export default async function NotificationPreferencesPage() {
  const initial=await getNotificationPreferences(),t=await getTranslations("notificationUi");
  return <div className="space-y-6">
    <PageHeader title={t("preferences")} subtitle={t("preferencesPurpose")}>
      {initial.isAdmin&&<ButtonLink href="/app/settings/notifications" variant="outline">{t("channelSettings")}</ButtonLink>}
      <ButtonLink href="/app/notifications" variant="outline">{t("openInbox")}</ButtonLink>
    </PageHeader>
    <NotificationPreferences initial={initial}/>
  </div>;
}
