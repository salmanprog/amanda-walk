"use client";

import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import useApi from "@/utils/useApi";
import Badge from "@/components/ui/badge/Badge";
import ActionMenu from "@/components/ui/dropdown/ActionMenu";

interface BookingSchedule {
  scheduleDate?: string | Date | null;
  scheduleTime?: string | null;
  scheduleSlot?: string | null;
  isStarted?: boolean;
  isCompleted?: boolean;
}

interface Booking {
  id: number;
  userId: number;
  assignedTo: number | null;
  serviceCategoryId: number;
  serviceId: number;
  userName?: string;
  categoryName?: string;
  serviceName?: string;
  quantity: number;
  tax: number;
  discount: number;
  totalPrice: number;
  isPaid: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  scheduleDate?: string | null;
  scheduleTime?: string | null;
  scheduleSlot?: string | null;
  isStarted?: boolean;
  isCompleted?: boolean;
  schedules?: BookingSchedule[];
}

function formatScheduleDate(dateStr: string | Date | null | undefined): string {
  if (dateStr == null || dateStr === "") return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Unique booking days + completed/remaining + next pending date. */
function bookingDayCounts(booking: Booking): {
  total: number;
  complete: number;
  remaining: number;
  upcomingScheduleDate: string | null;
} {
  const rows: BookingSchedule[] =
    Array.isArray(booking.schedules) && booking.schedules.length > 0
      ? booking.schedules
      : booking.scheduleDate != null || booking.scheduleTime != null
        ? [
            {
              scheduleDate: booking.scheduleDate,
              scheduleTime: booking.scheduleTime,
              scheduleSlot: booking.scheduleSlot,
              isStarted: booking.isStarted,
              isCompleted: booking.isCompleted,
            },
          ]
        : [];

  const byKey = new Map<
    string,
    { isCompleted: boolean; scheduleDate: string | Date | null | undefined }
  >();
  for (const row of rows) {
    const dateKey =
      row.scheduleDate != null ? String(row.scheduleDate).slice(0, 10) : "";
    const timeKey =
      row.scheduleSlot != null && String(row.scheduleSlot).trim() !== ""
        ? String(row.scheduleSlot).trim()
        : row.scheduleTime != null
          ? String(row.scheduleTime).trim()
          : "";
    const key = `${dateKey}|${timeKey}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        isCompleted: !!row.isCompleted,
        scheduleDate: row.scheduleDate,
      });
      continue;
    }
    byKey.set(key, {
      isCompleted: !!(existing.isCompleted || row.isCompleted),
      scheduleDate: existing.scheduleDate ?? row.scheduleDate,
    });
  }

  const slots = Array.from(byKey.values());
  const total = slots.length;
  const complete = slots.filter((s) => s.isCompleted).length;

  const pending = slots
    .filter((s) => !s.isCompleted && s.scheduleDate != null)
    .map((s) => ({
      raw: s.scheduleDate!,
      time: new Date(s.scheduleDate!).getTime(),
    }))
    .filter((s) => Number.isFinite(s.time))
    .sort((a, b) => a.time - b.time);

  return {
    total,
    complete,
    remaining: Math.max(0, total - complete),
    upcomingScheduleDate: pending.length > 0 ? String(pending[0].raw) : null,
  };
}

export default function BookingList() {
  const [bookings, setBookings] = useState<Booking[]>([]);

  const { data, loading, fetchApi } = useApi({
    url: "/api/users/booking",
    method: "GET",
    type: "manual",
    requiresAuth: true,
  });

  useEffect(() => {
    document.title = "Admin | Bookings";
  }, []);

  useEffect(() => {
    fetchApi();
  }, []);

  useEffect(() => {
    if (data && Array.isArray(data)) {
      setBookings(data);
    }
  }, [data]);

  const statusColor = (status: string) => {
    switch (status) {
      case "PENDING":
        return "warning";
      case "CONFIRMED":
        return "success";
      case "COMPLETED":
        return "success";
      case "CANCELLED":
        return "error";
      default:
        return "warning";
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 pb-3 pt-4 dark:border-gray-800 dark:bg-white/[0.03] sm:px-6">
      <div className="flex flex-col gap-2 mb-4 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          All Bookings
        </h3>
      </div>

      <div className="max-w-full overflow-x-auto">
        <Table>
          <TableHeader className="border-gray-100 dark:border-gray-800 border-y">
            <TableRow>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                ID
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                User Name
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Category
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Service
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-center text-theme-xs dark:text-gray-400"
              >
                Total Booking Day
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-center text-theme-xs dark:text-gray-400"
              >
                Complete Booking Day
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-center text-theme-xs dark:text-gray-400"
              >
                Remaining Booking Day
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Upcoming Schedule date
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Total
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Status
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Action
              </TableCell>
            </TableRow>
          </TableHeader>

          <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={11}
                  className="py-8 text-center text-gray-500"
                >
                  Loading bookings...
                </TableCell>
              </TableRow>
            ) : bookings.length > 0 ? (
              bookings.map((booking) => {
                const days = bookingDayCounts(booking);
                return (
                <TableRow key={booking.id}>
                  <TableCell className="py-3 text-gray-500 text-theme-sm dark:text-gray-400">
                    {booking.id}
                  </TableCell>
                  <TableCell className="py-3 text-gray-500 text-theme-sm dark:text-gray-400">
                    {booking.userName ?? booking.userId}
                  </TableCell>
                  <TableCell className="py-3 text-gray-500 text-theme-sm dark:text-gray-400">
                    {booking.categoryName ?? booking.serviceCategoryId}
                  </TableCell>
                  <TableCell className="py-3 text-gray-500 text-theme-sm dark:text-gray-400">
                    {booking.serviceName ?? booking.serviceId}
                  </TableCell>
                  <TableCell className="py-3 text-center text-gray-500 text-theme-sm dark:text-gray-400 tabular-nums">
                    {days.total}
                  </TableCell>
                  <TableCell className="py-3 text-center text-gray-500 text-theme-sm dark:text-gray-400 tabular-nums">
                    {days.complete}
                  </TableCell>
                  <TableCell className="py-3 text-center text-gray-500 text-theme-sm dark:text-gray-400 tabular-nums">
                    {days.remaining}
                  </TableCell>
                  <TableCell className="py-3 text-gray-500 text-theme-sm dark:text-gray-400">
                    {formatScheduleDate(days.upcomingScheduleDate)}
                  </TableCell>
                  <TableCell className="py-3 text-gray-500 text-theme-sm dark:text-gray-400">
                    ${Number(booking.totalPrice).toFixed(2)}
                  </TableCell>
                  <TableCell className="py-3">
                    <Badge size="sm" color={statusColor(booking.status)}>
                      {booking.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 text-center">
                    <ActionMenu
                        viewUrl={`/admin/booking/edit/${booking.id}`}
                      />
                </TableCell>
                </TableRow>
              );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={11}
                  className="py-8 text-center text-gray-500"
                >
                  No bookings found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
