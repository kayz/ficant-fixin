import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "../src/App";
import { LAUNCH_MESSAGE_TYPE } from "../src/ficant/runtime";

function dispatchLaunch(origin: string, credentialValue: string) {
  const event = new MessageEvent("message", {
    origin,
    data: {
      type: LAUNCH_MESSAGE_TYPE,
      credential: new TextEncoder().encode(credentialValue),
      scopes: ["experiment:read", "experiment:write"],
      expiresAt: Date.now() + 60_000,
    },
  });
  Object.defineProperty(event, "source", { value: window.parent });
  fireEvent(window, event);
}

describe("Fixin Classic launch gate", () => {
  it("does not render the workbench before Ficant authorization", () => {
    render(<App />);

    expect(screen.getByTestId("launch-gate")).toBeVisible();
    expect(screen.queryByTestId("workbench-view-workbench")).not.toBeInTheDocument();
  });

  it("opens after an authorized in-memory launch message", async () => {
    render(<App />);
    dispatchLaunch("http://127.0.0.1:4173", "short-lived-fixture-credential");

    await waitFor(() => expect(screen.queryByTestId("launch-gate")).not.toBeInTheDocument());
    expect(screen.getByText("Ficant 已授权")).toBeVisible();
    expect(JSON.stringify({ ...localStorage })).not.toContain("short-lived-fixture-credential");
  });

  it("ignores a credential sent by another origin", () => {
    render(<App />);

    dispatchLaunch("https://attacker.example", "attacker-secret");

    expect(screen.getByTestId("launch-gate")).toBeVisible();
  });
});
