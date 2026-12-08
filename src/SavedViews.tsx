import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bookmark, ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { decode, encode, type Manifest } from "./analytics";

type View = { id: string; name: string; query: string };
type State = {
  user: string | null;
  views?: View[];
  revision?: string;
  clientId?: string | null;
  nonce?: string | null;
};
type Google = {
  accounts: {
    id: {
      initialize: (config: object) => void;
      renderButton: (holder: HTMLElement, options: object) => void;
      disableAutoSelect: () => void;
    };
  };
};
declare global {
  interface Window {
    google?: Google;
  }
}
const deviceKey = "burger-town.views.v1";
function localViews(): View[] {
  try {
    const list = JSON.parse(localStorage.getItem(deviceKey) || "[]");
    return Array.isArray(list)
      ? list.filter(
          (v) =>
            typeof v?.id === "string" &&
            typeof v.name === "string" &&
            typeof v.query === "string",
        )
      : [];
  } catch {
    return [];
  }
}
async function request(body?: object) {
  const res = await fetch("/api/account", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    credentials: "same-origin",
    cache: "no-store",
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Account service is unavailable.");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "The request failed.");
  return data;
}
let googleScript: Promise<void> | undefined;
function loadGoogle() {
  if (window.google) return Promise.resolve();
  if (!googleScript)
    googleScript = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        googleScript = undefined;
        script.remove();
        reject(Error("Google sign-in could not load. Refresh to try again."));
      };
      document.head.append(script);
    });
  return googleScript;
}
export default function SavedViews({ m }: { m: Manifest }) {
  const params = new URLSearchParams(location.search);
  const current = encode(
    decode(new URLSearchParams(params.get("view") || ""), m),
    m,
  ).toString();
  const base =
    params.get("site") === "pages"
      ? "https://samaym27.github.io/burger-town-analytics/"
      : "./";
  const link = (q: string) => base + (q ? "?" + q : "");
  const [state, setState] = useState<State>({ user: null }),
    [device, setDevice] = useState<View[]>(localViews);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [error, setError] = useState("");
  const [name, setName] = useState(""),
    [edit, setEdit] = useState(""),
    [draft, setDraft] = useState("");
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    request()
      .then((v) => {
        if (active) setState(v);
      })
      .catch(() => {
        if (active)
          setError(
            "Account sync is unavailable. Device saves are still available.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const update = () => setDevice(localViews());
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  useEffect(() => {
    if (loading || state.user || !state.clientId || !target.current) return;
    let active = true;
    loadGoogle()
      .then(() => {
        if (!active || !target.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: state.clientId,
          nonce: state.nonce,
          auto_select: false,
          callback: async ({ credential }: { credential: string }) => {
            setBusy(true);
            setError("");
            try {
              await request({ action: "login", credential });
              setState(await request());
              setMsg(
                "Signed in. New views will be saved to your Google account.",
              );
            } catch (e) {
              setError((e as Error).message);
              // A tab left open can outlive its sign-in nonce.
              try {
                setState(await request());
              } catch {
                setError("Could not reconnect. Refresh the page to sign in again.");
              }
            } finally {
              setBusy(false);
            }
          },
        });
        target.current.replaceChildren();
        window.google.accounts.id.renderButton(target.current, {
          theme: "outline",
          size: "large",
          text: "signin_with",
          shape: "rectangular",
        });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [loading, state.user, state.clientId, state.nonce]);
  async function submit(action: "create" | "rename" | "delete", id?: string) {
    const label = (action === "rename" ? draft : name).trim();
    if (action !== "delete" && !label) return;
    setBusy(true);
    setMsg("");
    setError("");
    try {
      if (state.user) {
        setState(
          await request({
            action,
            id,
            name: label,
            query: current,
            revision: state.revision,
          }),
        );
      } else {
        let next = localViews();
        if (action === "create") {
          if (next.length >= 100)
            throw Error("Remove a view before adding another.");
          next = [
            ...next,
            { id: crypto.randomUUID(), name: label, query: current },
          ];
        }
        if (action === "rename")
          next = next.map((v) => (v.id === id ? { ...v, name: label } : v));
        if (action === "delete") next = next.filter((v) => v.id !== id);
        localStorage.setItem(deviceKey, JSON.stringify(next));
        setDevice(next);
      }
      if (action === "create") setName("");
      setEdit("");
      setMsg(
        action === "delete"
          ? "View deleted."
          : action === "rename"
            ? "View renamed."
            : state.user
              ? "View saved to your account."
              : "View saved on this device.",
      );
    } catch (e) {
      setError((e as Error).message);
      if (state.user)
        try {
          setState(await request());
        } catch {
          /* Keep the last visible list. */
        }
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await request({ action: "logout" });
      window.google?.accounts.id.disableAutoSelect();
      setState(await request());
      setMsg("Signed out.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const views = state.user ? state.views || [] : device;
  const filters =
    [...new URLSearchParams(current)].map(([, value]) => value).join(" · ") ||
    "All outlets · Full reporting period";
  return (
    <main className="account-shell">
      <a className="back" href={link(current)}>
        <ChevronLeft size={16} />
        Sales overview
      </a>
      <section className="card account-card">
        <div className="account-brand">
          <img src="./favicon.svg" alt="" width="36" height="36" />
          Burger Town
        </div>
        <h1>Saved views</h1>
        <div className="who">
          {loading ? (
            "Loading account…"
          ) : state.user ? (
            <>
              <span>
                Signed in as <strong>{state.user}</strong>
              </span>
              <button className="flat" disabled={busy} onClick={logout}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <p>
                {state.clientId
                  ? "Sign in to keep your views across devices, or save on this device."
                  : "Views saved here are available on this device."}
              </p>
              <div ref={target} />
            </>
          )}
        </div>
        <form
          className="save-form"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            submit("create");
          }}
        >
          <label htmlFor="view-name">Save current selection</label>
          <p>{filters}</p>
          <div>
            <input
              id="view-name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="View name"
            />
            <button
              disabled={loading || busy || !name.trim()}
              className="primary"
            >
              <Bookmark size={15} />
              Save
            </button>
          </div>
        </form>
        <h2>{state.user ? "Your account views" : "On this device"}</h2>
        {!views.length && <p>No saved views yet.</p>}
        <ul>
          {views.map((v) => (
            <li key={v.id}>
              {edit === v.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit("rename", v.id);
                  }}
                >
                  <input
                    aria-label="New view name"
                    autoFocus
                    maxLength={80}
                    required
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <button disabled={busy} className="outline">
                    Save name
                  </button>
                  <button
                    type="button"
                    className="flat"
                    onClick={() => setEdit("")}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <a href={link(v.query)}>{v.name}</a>
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={"Rename " + v.name}
                    onClick={() => {
                      setEdit(v.id);
                      setDraft(v.name);
                    }}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={"Delete " + v.name}
                    onClick={() => submit("delete", v.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <p role="status">{msg}</p>
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
