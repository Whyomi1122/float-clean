// lib/use-phone-shell.ts
// 判断「现在是不是手机端」：竖屏按宽度认、横屏按高度认（跟 styles/phone-shell.css 同一条规则），
// 触屏 + 窄屏才算，光把窗口拖窄不算（否则电脑上缩窗口会误判成手机）。

"use client";

import { useEffect, useState } from "react";

export const PHONE_SHELL_QUERY =
    "(max-width: 500px) and (hover: none) and (pointer: coarse), (max-height: 500px) and (hover: none) and (pointer: coarse)";

export function usePhoneShell(): boolean {
    const [isPhone, setIsPhone] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const mq = window.matchMedia(PHONE_SHELL_QUERY);
        const apply = () => setIsPhone(mq.matches);
        apply();
        mq.addEventListener("change", apply);
        return () => mq.removeEventListener("change", apply);
    }, []);

    return isPhone;
}
