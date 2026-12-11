import { appIcon } from "@/lib/app-icon";

// Also the manifest's install icon (app/manifest.ts), so it is large enough for a home screen.
export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return appIcon(size.width);
}
