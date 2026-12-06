import "../app/globals.css?reader-stage";
import "./pages.css?reader-stage";
import "./touch-reader.css";

export function enableMobileViewport(){
  document.querySelector('meta[name="viewport"]')?.setAttribute("content","width=device-width, initial-scale=1.0, viewport-fit=cover");
  const scheme=document.createElement("meta");
  scheme.name="color-scheme";scheme.content="dark light";
  document.head.append(scheme);
}
