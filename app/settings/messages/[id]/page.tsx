"use client";

import { useParams } from "next/navigation";
import { MessageThread } from "@/components/SeekerMessages";

export default function SettingsThread() {
  const { id } = useParams<{ id: string }>();
  return <MessageThread id={id} />;
}
