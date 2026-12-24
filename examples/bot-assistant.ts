import { createSploopAPI, StateMachine, Vec2 } from "../src/index.js";

const api = createSploopAPI({ commandPrefix: "!" }).start();

const apple = api.data.getItemByName("Apple")!;
let enabled = false;

const fsm = new StateMachine<typeof api>()
  .addState({
    name: "idle",
    onTick(_dt, ctx) {
      const target = ctx.targets.select({ types: ["player"], excludeClan: true, maxRange: 400 });
      if (target) return "engage";
    },
  })
  .addState({
    name: "engage",
    onTick(_dt, ctx) {
      const me = ctx.world.getLocalPlayer();
      if (me.health < 55) return "heal";
      const target = ctx.targets.select({ types: ["player"], excludeClan: true, maxRange: 450 });
      if (!target) return "idle";
      const angle = new Vec2(me.x, me.y).angleTo(target);
      ctx.actions.aim(angle);
      ctx.actions.move(angle);
      ctx.actions.attack(angle);
    },
  })
  .addState({
    name: "heal",
    onEnter(ctx) {
      ctx.actions.placeItem(apple.id);
    },
    onTick(_dt, ctx) {
      if (ctx.world.getLocalPlayer().health >= 85) return "idle";
    },
  });

fsm.setState("idle", api);

api.commands.register({
  name: "bot",
  permission: "self",
  description: "Toggle assistant bot (on/off)",
  handler: ([arg]) => {
    enabled = arg !== "off";
    api.hud.toast(`Bot ${enabled ? "enabled" : "disabled"}`);
  },
});

api.mods.register({
  id: "bot-assistant",
  name: "Bot Assistant",
  version: "1.0.0",
  onTick(dt) {
    if (enabled) fsm.tick(dt, api);
  },
});
