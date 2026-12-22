import { admin, getUser } from "@/lib/server";
import { BADGES, CERT_MAX, CERT_TYPES, VIDEO_MAX, VIDEO_TYPES } from "@/lib/media";

const BUCKET = "caregiver-media";
const str = (v: unknown) => (typeof v === "string" ? v : "");
const EXT: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

async function sign(path: string) {
  const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = str(body.action);

    // Public: the approved intro video of one caregiver.
    if (action === "public_video") {
      const { data } = await admin.from("provider_media").select("file_path").eq("provider_id", str(body.provider_id)).eq("kind", "video").eq("status", "approved").maybeSingle();
      return Response.json({ url: data ? await sign(data.file_path) : null });
    }

    const user = await getUser(req);
    if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
    const { data: prov } = await admin.from("provider_profiles").select("id").eq("id", user.id).maybeSingle();
    if (!prov) return Response.json({ error: "Only caregivers can do this." }, { status: 403 });

    if (action === "list") {
      const { data } = await admin.from("provider_media").select("id, kind, badge_type, label, status, reject_reason, created_at, file_path").eq("provider_id", user.id).order("created_at", { ascending: false });
      const rows = await Promise.all((data ?? []).map(async ({ file_path, ...r }) => ({ ...r, url: r.kind === "video" ? await sign(file_path) : null })));
      return Response.json({ items: rows });
    }

    if (action === "upload_url") {
      const kind = str(body.kind);
      const type = str(body.contentType);
      const size = Number(body.size);
      if (kind !== "video" && kind !== "badge") return Response.json({ error: "Unknown type." }, { status: 400 });
      const okType = (kind === "video" ? VIDEO_TYPES : CERT_TYPES).includes(type);
      if (!okType) return Response.json({ error: kind === "video" ? "Please use an MP4, MOV or WebM video." : "Please use a JPG, PNG or PDF." }, { status: 400 });
      if (!(size > 0) || size > (kind === "video" ? VIDEO_MAX : CERT_MAX)) return Response.json({ error: kind === "video" ? "Video must be under 50 MB. A 30 to 60 second clip is plenty." : "File must be under 10 MB." }, { status: 400 });
      const path = `${user.id}/${crypto.randomUUID()}.${EXT[type]}`;
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error || !data) return Response.json({ error: "Could not start the upload." }, { status: 500 });
      return Response.json({ path, token: data.token });
    }

    if (action === "submit") {
      const kind = str(body.kind);
      const path = str(body.path);
      if (!path.startsWith(`${user.id}/`) || path.includes("..")) return Response.json({ error: "Bad file." }, { status: 400 });
      const badge = str(body.badge_type);
      const label = str(body.label).trim().slice(0, 80);
      if (kind === "badge") {
        if (!BADGES[badge]) return Response.json({ error: "Pick a badge type." }, { status: 400 });
        if (badge === "other" && !label) return Response.json({ error: "Name the certificate." }, { status: 400 });
        const { count } = await admin.from("provider_media").select("id", { count: "exact", head: true }).eq("provider_id", user.id).eq("kind", "badge");
        if ((count ?? 0) >= 10) return Response.json({ error: "You can have up to 10 badges." }, { status: 400 });
      } else if (kind === "video") {
        const { data: old } = await admin.from("provider_media").select("id, file_path").eq("provider_id", user.id).eq("kind", "video");
        if (old?.length) {
          await admin.storage.from(BUCKET).remove(old.map((o) => o.file_path));
          await admin.from("provider_media").delete().in("id", old.map((o) => o.id));
        }
      } else return Response.json({ error: "Unknown type." }, { status: 400 });
      const { error } = await admin.from("provider_media").insert({ provider_id: user.id, kind, badge_type: kind === "badge" ? badge : null, label: label || null, file_path: path, ...(kind === "video" ? { status: "approved", reviewed_at: new Date().toISOString() } : {}) });
      if (error) return Response.json({ error: "Could not save." }, { status: 500 });
      return Response.json({ ok: true });
    }

    if (action === "delete") {
      const { data: row } = await admin.from("provider_media").select("id, file_path").eq("id", str(body.id)).eq("provider_id", user.id).maybeSingle();
      if (!row) return Response.json({ error: "Not found." }, { status: 404 });
      await admin.storage.from(BUCKET).remove([row.file_path]);
      await admin.from("provider_media").delete().eq("id", row.id);
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Unknown action." }, { status: 400 });
  } catch {
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
