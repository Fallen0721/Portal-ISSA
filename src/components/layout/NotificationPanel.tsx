import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { clsx } from "clsx";
import { useAuth } from "../../hooks/useAuth";
import { useNotificationStore, Notification } from "../../stores/notifications.store";
import { EmptyNotice } from "../ui/EmptyNotice";
import { buttonStyles } from "../ui/styles";
import { usePopover } from "../ui/usePopover";

const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.floor(hours / 24)} d`;
};

const NotificationItem = ({
  notification,
  onClick,
}: {
  notification: Notification;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-start gap-2.5 border-b border-slate-100 px-4 py-3 text-left transition-colors last:border-none hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
  >
    <span
      aria-hidden
      className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", notification.read ? "bg-transparent" : "bg-primary-600")}
    />
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      <span
        className={clsx(
          "block text-[13px] leading-[18px]",
          notification.read ? "text-slate-600" : "font-semibold text-slate-900",
        )}
      >
        {notification.title}
      </span>
      <span className="mt-0.5 block text-[12px] leading-4 text-slate-500">{notification.message}</span>
    </span>
    <span className="shrink-0 text-[12px] leading-[18px] text-slate-500">{timeAgo(notification.createdAt)}</span>
  </button>
);

const NotificationList = ({ onClose }: { onClose: () => void }) => {
  const navigate = useNavigate();
  const { notifications, loadNotifications, markAsRead, markAllAsRead, getUnreadCount } =
    useNotificationStore();
  const displayed = notifications.slice(0, 20);
  const unread = getUnreadCount();

  const handleClick = async (n: Notification) => {
    await markAsRead(n.id);
    if (n.linkTo) navigate(n.linkTo);
    onClose();
  };

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  return (
    <div
      role="dialog"
      aria-label="Notificaciones"
      className="fixed inset-x-2 top-[54px] z-50 animate-sp-pop overflow-hidden rounded border border-slate-200 bg-white text-slate-900 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-96"
    >
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2">
        <p className="text-[14px] font-semibold">
          Notificaciones
          {unread > 0 && <span className="ml-1.5 font-normal text-slate-500">({unread} sin leer)</span>}
        </p>
        {unread > 0 && (
          <button type="button" onClick={() => void markAllAsRead()} className={buttonStyles.link}>
            Marcar todas
          </button>
        )}
      </div>
      <div className="max-h-[min(24rem,70dvh)] overflow-y-auto">
        {displayed.length === 0 ? (
          <EmptyNotice compact title="Sin notificaciones" />
        ) : (
          displayed.map((n) => (
            <NotificationItem key={n.id} notification={n} onClick={() => void handleClick(n)} />
          ))
        )}
      </div>
    </div>
  );
};

/** Campana de la barra superior. */
export const NotificationBell = () => {
  const { user } = useAuth();
  const unreadCount = useNotificationStore((s) => s.getUnreadCount());
  const loadNotifications = useNotificationStore((s) => s.loadNotifications);
  const clearNotifications = useNotificationStore((s) => s.clear);
  const { open, setOpen, toggle, containerRef, triggerRef } = usePopover();

  useEffect(() => {
    if (!user) {
      clearNotifications();
      return;
    }
    void loadNotifications();
  }, [clearNotifications, loadNotifications, user?.id]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : "Notificaciones"}
        className={clsx(
          "relative flex h-9 w-9 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
          open ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
        )}
      >
        <Bell size={18} strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-bright px-1 text-[10px] font-semibold text-shell"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>
      {open && <NotificationList onClose={() => setOpen(false)} />}
    </div>
  );
};
