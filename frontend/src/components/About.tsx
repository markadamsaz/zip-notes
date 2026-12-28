import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "./ui/button";
import { showIntro, showLegal } from "@/lib/zip-intro";

export function WatchIntro() {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-blue-600 p-5 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/zip.png" alt="" width={64} height={60} className="rounded-full bg-white object-contain p-1.5" />
      <div className="flex-1">
        <h3 className="text-lg font-semibold">New here?</h3>
        <p className="text-sm">Zip can show you around any time. It also sets up your AI key and permissions.</p>
      </div>
      <button type="button" onClick={showIntro} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        Watch the intro again
      </button>
    </div>
  );
}

export function AboutZipNotes({ plain = false }: { plain?: boolean }) {
  const [version, setVersion] = useState("");
  useEffect(() => { getVersion().then(setVersion).catch(() => {}); }, []);
  return (
    <div className={plain ? "" : "rounded-lg border border-gray-200 bg-white p-6 shadow-sm"}>
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon_128x128.png" alt="" width={64} height={64} />
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Zip Notes {version}</h3>
          <p className="text-sm text-gray-600">Free from Mark Adams. Based on Meetily, an open source app by Zackriya Solutions.</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-gray-600">No ads, no tracking, no account.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => showLegal("terms")}>Terms of Service</Button>
        <Button variant="outline" size="sm" onClick={() => showLegal("privacy")}>Privacy Policy</Button>
        <Button variant="outline" size="sm" onClick={() => showLegal("credits")}>Credits</Button>
        <Button variant="outline" size="sm" onClick={() => invoke("open_external_url", { url: "https://markadamsaz.com" })}>markadamsaz.com</Button>
      </div>
    </div>
  );
}
