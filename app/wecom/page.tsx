import { redirect } from "next/navigation";

export default function WecomEntryPage() {
  redirect("/api/wecom/oauth/start");
}
