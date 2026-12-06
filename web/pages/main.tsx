import React from "react";
import {createRoot} from "react-dom/client";
import Theater from "./theater";
import {setupStaticMedia} from "./static-media";
import {loadVisitorCount} from "./visit-counter";
import {usesMobileReader} from "./reader-device.mjs";

setupStaticMedia();
function recordVisit(){void loadVisitorCount().catch(()=>window.setTimeout(recordVisit,60_000));}
recordVisit();
const mobile=usesMobileReader(navigator);
if(mobile){
  document.querySelector('meta[name="viewport"]')?.setAttribute("content","width=device-width, initial-scale=1.0, viewport-fit=cover");
  const scheme=document.createElement("meta");
  scheme.name="color-scheme";scheme.content="dark light";
  document.head.append(scheme);
}
const styles=mobile?import("./mobile-reader"):import("./desktop-reader.css");
void styles.then(()=>createRoot(document.getElementById("root")!).render(<Theater mobile={mobile}/>));
