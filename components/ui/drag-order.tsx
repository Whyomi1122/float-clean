"use client";

/**
 * 拖动排序（2026-11-29）
 *
 * 移动端可用的极简实现：不用 HTML5 DnD（iOS Safari 不支持 touch 拖拽），
 * 而是用 Pointer 事件 + elementFromPoint 找到手指下的目标行。
 *
 * 用法：
 *   const { draggingId, dragHandleProps, sortRowProps } = useDragOrder({
 *     onReorder: (fromId, toId) => reorder(fromId, toId),
 *   });
 *
 *   <div {...sortRowProps(config.id)}>        // 必须：给行加 data-sort-id
 *     <span {...dragHandleProps(config.id)}>  // 拖这里才会拖动
 *       <GripVertical size={16} />
 *     </span>
 *     ...
 *   </div>
 *
 * 2026-11-30 修：
 * - 之前把「被拖的行 id」写进了同一个 ref，每换位一次就被覆盖成目标行 id，
 *   第二次拖动就变成「搬错行」，列表越拖越乱（用户看到的「乱码/重影」）。
 *   现在拆成 draggedIdRef（整场手势固定）和 lastOverIdRef（防重复触发）。
 * - 拖动期间禁掉 body 的文本选择：iOS 长按会弹出选择高亮盖住好几行字，看着像乱码。
 * - 位移按 requestAnimationFrame 合批，避免一次手势触发几十次 setState 造成闪动。
 */

import { useCallback, useEffect, useRef, useState } from "react";

type Options = {
    /** 把 fromId 移动到 toId 所在位置（调用方负责落库） */
    onReorder: (fromId: string, toId: string) => void;
};

export function useDragOrder({ onReorder }: Options) {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    /** 整场手势里被拖动的行 id（手势开始后不再改变） */
    const draggedIdRef = useRef<string | null>(null);
    /** 上一次已经换位到的目标行 id，避免同一目标被重复触发 */
    const lastOverIdRef = useRef<string | null>(null);
    const onReorderRef = useRef(onReorder);
    onReorderRef.current = onReorder;

    useEffect(() => {
        if (!draggingId) return;

        // 拖动期间禁掉文本选择（iOS 长按的选择高亮/放大镜会盖住好几行）
        const body = document.body;
        const prevUserSelect = body.style.userSelect;
        const prevWebkitUserSelect = body.style.getPropertyValue("-webkit-user-select");
        body.style.userSelect = "none";
        body.style.setProperty("-webkit-user-select", "none");

        let frame = 0;
        let pendingPoint: { x: number; y: number } | null = null;

        const apply = () => {
            frame = 0;
            const point = pendingPoint;
            pendingPoint = null;
            const draggedId = draggedIdRef.current;
            if (!point || !draggedId) return;
            const element = document.elementFromPoint(point.x, point.y);
            const row = element?.closest?.("[data-sort-id]") as HTMLElement | null;
            const targetId = row?.dataset.sortId;
            if (!targetId) return;
            if (targetId === draggedId || targetId === lastOverIdRef.current) return;
            lastOverIdRef.current = targetId;
            onReorderRef.current(draggedId, targetId);
        };

        function handleMove(event: PointerEvent) {
            pendingPoint = { x: event.clientX, y: event.clientY };
            if (frame) return;
            frame = requestAnimationFrame(apply);
        }

        function handleEnd() {
            draggedIdRef.current = null;
            lastOverIdRef.current = null;
            setDraggingId(null);
        }

        window.addEventListener("pointermove", handleMove, { passive: true });
        window.addEventListener("pointerup", handleEnd);
        window.addEventListener("pointercancel", handleEnd);
        return () => {
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleEnd);
            window.removeEventListener("pointercancel", handleEnd);
            body.style.userSelect = prevUserSelect;
            body.style.setProperty("-webkit-user-select", prevWebkitUserSelect);
        };
    }, [draggingId]);

    const dragHandleProps = useCallback(
        (id: string) => ({
            onPointerDown: (event: React.PointerEvent) => {
                event.preventDefault();
                event.stopPropagation();
                draggedIdRef.current = id;
                lastOverIdRef.current = null;
                setDraggingId(id);
            },
            onClick: (event: React.MouseEvent) => {
                event.stopPropagation();
            },
            style: {
                touchAction: "none" as const,
                cursor: "grab" as const,
                userSelect: "none" as const,
                WebkitUserSelect: "none" as const,
                WebkitTouchCallout: "none" as const,
                WebkitTapHighlightColor: "transparent" as const,
            },
        }),
        [],
    );

    const sortRowProps = useCallback(
        (id: string) => ({
            "data-sort-id": id,
            "data-dragging": draggingId === id ? "" : undefined,
            style: { WebkitUserSelect: "none" as const, WebkitTouchCallout: "none" as const },
        }),
        [draggingId],
    );

    return { draggingId, dragHandleProps, sortRowProps };
}

/** 把 fromId 移到 toId 的位置，返回新数组（找不到时原样返回） */
export function moveItemById<T extends { id: string }>(items: T[], fromId: string, toId: string): T[] {
    const from = items.findIndex(item => item.id === fromId);
    const to = items.findIndex(item => item.id === toId);
    if (from < 0 || to < 0 || from === to) return items;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
}
