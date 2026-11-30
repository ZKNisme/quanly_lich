import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Lịch Bánh Bao — Lịch Tuần & Tính Lương",
    short_name: "Lịch Bánh Bao",
    description:
      "Quản lý lịch học, chốt ca làm, nhận thông báo & tính lương Part-time chủ đề Bánh Bao Nhím.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F6FAD9",
    theme_color: "#F6FAD9",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    shortcuts: [
      {
        name: "Xem nhanh hôm nay (Widget)",
        short_name: "Hôm nay",
        description: "Xem lịch sắp tới và thu nhập tuần dạng tiện ích gọn",
        url: "/widget",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Ví lương & Công việc",
        short_name: "Ví lương",
        description: "Mở nhanh Ví lương tuần, tháng và chốt giờ ca làm",
        url: "/?tab=income",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
