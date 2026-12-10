import React, { useEffect } from "react";

export default function GirlNextDoorGame() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "The Girl Next Door — Berlin, 1932–1943";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <div style={{ width: "100%", height: "100dvh", background: "#0b100d" }}>
      <iframe
        src="/Holocaust.html"
        style={{
          width: "100%",
          height: "100%",
          border: "none",
          display: "block"
        }}
        title="The Girl Next Door Game"
        allowFullScreen
      />
    </div>
  );
}