import React from "react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react"; // Using a standard icon since we don't have the exact DecisionIcon SVG for this

export default function PublicGirlNextDoorCard() {
  return (
    <section
      aria-labelledby="public-girl-next-door-title"
      className="mb-6 rounded-xl border p-5 shadow-sm"
      style={{
        background: "#111c17",
        borderColor: "#c9aa7060",
        color: "#eee3ca",
      }}
    >
      <div className="flex items-start gap-4">
        <div
          aria-hidden="true"
          style={{
            width: 48,
            minWidth: 48,
            color: "#c9aa70",
            display: "flex",
            justifyContent: "center",
            paddingTop: "4px"
          }}
        >
          <BookOpen size={32} strokeWidth={1.5} />
        </div>

        <div className="min-w-0 flex-1">
          <p
            className="mb-1 text-xs uppercase tracking-widest"
            style={{ color: "#c9aa70" }}
          >
            Public historical simulation · No sign-in required
          </p>

          <h2
            id="public-girl-next-door-title"
            className="text-xl font-bold"
          >
            The Girl Next Door
          </h2>

          <p className="mt-2 text-sm leading-relaxed">
            Take the role of Anna in Berlin, 1932–1943. Make decisions about friendship 
            and persecution, and read the real historical stories behind the simulation.
          </p>

          <Link
            to="/girl-next-door"
            className="mt-4 inline-block rounded-md px-4 py-2 text-sm font-bold transition-colors"
            style={{
              background: "#cfb079",
              color: "#172019",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "#e6cb99")}
            onMouseOut={(e) => (e.currentTarget.style.background = "#cfb079")}
          >
            Enter the story →
          </Link>
        </div>
      </div>
    </section>
  );
}