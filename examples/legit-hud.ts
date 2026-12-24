import { createSploopAPI } from "../src/index.js";

const api = createSploopAPI({ hudTheme: "glass" }).start();

api.hud.enableWidget("fps");
api.hud.enableWidget("ping");
api.hud.enableWidget("cps");
api.hud.enableWidget("keystrokes");
api.hud.enableWidget("resources");

api.menu.addSection({
  id: "hud",
  title: "Legit HUD",
  controls: [
    {
      type: "select",
      key: "theme",
      label: "HUD Theme",
      options: ["glass", "dark", "light"],
      defaultValue: "glass",
      onChange: (theme) => api.hud.setTheme(theme as "glass" | "dark" | "light"),
    },
    {
      type: "toggle",
      key: "showKeystrokes",
      label: "Keystrokes",
      defaultValue: true,
      onChange: (on) => (on ? api.hud.enableWidget("keystrokes") : api.hud.disableWidget("keystrokes")),
    },
  ],
});

api.hud.toast("Legit HUD loaded — press RightShift for settings!");
