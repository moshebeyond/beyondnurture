"use client";

import SeekerBookings from "@/components/SeekerBookings";
import { useSettings } from "../ctx";

export default function Bookings() {
  const { uid } = useSettings();
  return (
    <div className="rounded-2xl border border-[#E3E8D8] bg-white p-6 sm:p-9">
      <h1 className="text-2xl font-bold">My bookings</h1>
      <p className="mb-6 mt-1.5 text-[#5B6B5F]">Requests you have sent, upcoming care and past bookings.</p>
      <SeekerBookings uid={uid} />
    </div>
  );
}
