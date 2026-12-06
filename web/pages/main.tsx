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
const loaders={
  desktop:()=>import("./desktop-reader.css"),
  mobile:async()=>{
    const reader=await import("./mobile-reader");
    reader.enableMobileViewport();
  }
};
void loaders[mobile?"mobile":"desktop"]().then(()=>createRoot(document.getElementById("root")!).render(<Theater mobile={mobile}/>));
