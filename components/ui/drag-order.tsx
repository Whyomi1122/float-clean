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
 */

import { useCallback, useEffect, useRef, useState } from "react";

type Options = {
    /** 把 fromId 移动到 toId 所在位置（调用方负责落库） */
    onReorder: (fromId: string, toId: string) => void;
};

export function useDragOrder({ onReorder }: Options) {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const activeIdRef = useRef<string | null>(null);
    const onReorderRef = useRef(onReorder);
    onReorderRef.current = onReorder;

    useEffect(() => {
        if (!draggingId) return;

        function handleMove(event: PointerEvent) {
            const fromId = activeIdRef.current;
            if (!fromId) return;
            const element = document.elementFromPoint(event.clientX, event.clientY);
            const row = element?.closest?.("[data-sort-id]") as HTMLElement | null;
            const targetId = row?.dataset.sortId;
            if (!targetId || targetId === fromId) return;
            activeIdRef.current = targetId;
            onReorderRef.current(fromId, targetId);
        }

        function handleEnd() {
            activeIdRef.current = null;
            setDraggingId(null);
        }

        window.addEventListener("pointermove", handleMove, { passive: true });
        window.addEventListener("pointerup", handleEnd);
        window.addEventListener("pointercancel", handleEnd);
        return () => {
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleEnd);
            window.removeEventListener("pointercancel", handleEnd);
        };
    }, [draggingId]);

    const dragHandleProps = useCallback(
        (id: string) => ({
            onPointerDown: (event: React.PointerEvent) => {
                event.preventDefault();
                event.stopPropagation();
                activeIdRef.current = id;
                setDraggingId(id);
            },
            onClick: (event: React.MouseEvent) => {
                event.stopPropagation();
            },
            style: { touchAction: "none" as const, cursor: "grab" as const },
        }),
        [],
    );

    const sortRowProps = useCallback(
        (id: string) => ({
            "data-sort-id": id,
            "data-dragging": draggingId === id ? "" : undefined,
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
