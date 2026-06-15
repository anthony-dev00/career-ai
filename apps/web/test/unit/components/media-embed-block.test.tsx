// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CurriculumInstUIProvider } from "@/components/curriculum/CurriculumInstUIProvider";
import {
  MediaEmbedBlock,
  type MediaEmbedNode,
} from "@/components/curriculum/widgets/MediaEmbedBlock";

globalThis.React = React;

const node: MediaEmbedNode = {
  type: "media_embed",
  videoId: "abc123",
  durationSec: 360,
  title: "How to write a great resume",
  channelName: "Khan Academy",
  reflectionPrompt: "Name two sections you would emphasize.",
};

function renderBlock(props?: Partial<React.ComponentProps<typeof MediaEmbedBlock>>) {
  return render(
    <CurriculumInstUIProvider>
      <MediaEmbedBlock node={node} {...props} />
    </CurriculumInstUIProvider>,
  );
}

describe("MediaEmbedBlock", () => {
  it("renders thumbnail before play", () => {
    renderBlock();
    expect(screen.getByAltText(/Thumbnail for/)).toBeInTheDocument();
    expect(screen.queryByTitle(node.title)).toBeNull();
  });

  it("shows duration badge", () => {
    renderBlock();
    expect(screen.getByText(/6 min/)).toBeInTheDocument();
  });

  it("swaps to iframe on play click", () => {
    renderBlock();
    // InstUI IconButton exposes its `screenReaderLabel` via a
    // visually-hidden child span (not aria-label) — its accessible
    // name is the inner text, so query by button role + name.
    const playButton = screen.getByRole("button", {
      name: /Play How to write/,
    });
    fireEvent.click(playButton);
    expect(screen.getByTitle(node.title)).toBeInTheDocument();
  });

  it("shows reflection prompt", () => {
    renderBlock();
    expect(screen.getByText(/Name two sections/)).toBeInTheDocument();
  });
});
