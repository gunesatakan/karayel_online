type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};

type FullscreenRoot = HTMLElement & { webkitRequestFullscreen?: () => void };

export function fullscreenState(doc: FullscreenDocument = document) {
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return "exit";
  const root: FullscreenRoot = doc.documentElement;
  const enabled = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled;
  return enabled !== false && (root.requestFullscreen || root.webkitRequestFullscreen) ? "enter" : "unavailable";
}

// Request the whole page so the DOM controls stay visible over Phaser's canvas.
// This must run in the user's gesture, before any asynchronous work.
export async function toggleGameFullscreen(doc: FullscreenDocument = document) {
  const root: FullscreenRoot = doc.documentElement;
  switch (fullscreenState(doc)) {
    case "exit":
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else doc.webkitExitFullscreen?.();
      break;
    case "enter":
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
      else root.webkitRequestFullscreen?.();
      break;
  }
}

export function onFullscreenChange(listener: () => void) {
  document.addEventListener("fullscreenchange", listener);
  document.addEventListener("webkitfullscreenchange", listener);
}
