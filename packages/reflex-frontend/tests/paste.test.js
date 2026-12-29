import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import usePasteHandler from "$/utils/helpers/paste";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("pasting dispatches the event without consuming its result stream", async () => {
  const then = vi.fn();
  const handler = vi.fn(() => ({ then }));
  function Listener() {
    usePasteHandler([], {}, handler);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await act(() => root.render(createElement(Listener)));
    document.dispatchEvent(
      Object.assign(new Event("paste"), {
        clipboardData: {
          items: [
            {
              kind: "string",
              type: "text/plain",
              getAsString: (cb) => cb("abc"),
            },
          ],
        },
      }),
    );
    await vi.waitFor(() =>
      expect(handler).toHaveBeenCalledWith([["text/plain", "abc"]]),
    );
    expect(then).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
  }
});

describe("with target ids", () => {
  let handler;
  let root;

  /** Mount a component that handles pastes into the given targets. */
  const mount = async (targetIds) => {
    const Listener = () => {
      usePasteHandler(targetIds, {}, handler);
      return null;
    };
    await act(() => root.render(createElement(Listener)));
  };

  const addInput = (id) => {
    const input = document.createElement("input");
    input.id = id;
    document.body.append(input);
    return input;
  };

  /** Let the DOM observer see earlier changes, paste, and wait for the event. */
  const paste = async (element, text) => {
    await new Promise((resolve) => setTimeout(resolve));
    element.dispatchEvent(
      Object.assign(new Event("paste", { bubbles: true }), {
        clipboardData: {
          items: [
            {
              kind: "string",
              type: "text/plain",
              getAsString: (cb) => cb(text),
            },
          ],
        },
      }),
    );
    await new Promise((resolve) => setTimeout(resolve));
  };

  const pasted = () => handler.mock.calls.map(([[[, text]]]) => text);

  beforeEach(() => {
    handler = vi.fn();
    root = createRoot(document.createElement("div"));
  });
  afterEach(async () => {
    await act(() => root.unmount());
    document.body.replaceChildren();
  });

  test("a target that is replaced keeps its handler", async () => {
    const first = addInput("target");
    await mount(["target"]);
    await paste(first, "first");

    first.remove();
    await paste(first, "removed");
    const second = addInput("target");
    await paste(second, "second");

    expect(pasted()).toEqual(["first", "second"]);
  });

  test("a target works while another one does not exist", async () => {
    const present = addInput("present");
    await mount(["present", "late"]);
    await paste(present, "present");
    await paste(addInput("late"), "late");
    await paste(present, "present again");

    expect(pasted()).toEqual(["present", "late", "present again"]);
  });

  test("nothing is handled after the component is unmounted", async () => {
    const present = addInput("present");
    await mount(["present", "late"]);
    await act(() => root.render(null));
    await paste(present, "present");
    await paste(addInput("late"), "late");

    expect(pasted()).toEqual([]);
  });
});
