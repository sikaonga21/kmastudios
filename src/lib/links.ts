import type { StudioSettings } from "../../shared/types";

export function whatsappLink(settings: StudioSettings, message: string): string {
  return `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function telLink(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function mailLink(email: string, subject = ""): string {
  return `mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function shareOrCopy(title: string, url: string): Promise<"shared" | "copied" | "failed"> {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch {
      // Cancelled by the person; fall through to copying.
    }
  }
  return (await copyText(url)) ? "copied" : "failed";
}
