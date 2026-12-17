const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const THEMES = require("./themes")

const DEFAULTS = { theme: "halo-shader", opacity: 0.2, paused: false }
const OPACITIES = [0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5]

module.exports = plugin.defineWindow((ctx) => {
  const Store = ctx.GetService("Store")
  const Dialog = ctx.GetService("Dialog")
  const pref = Store.Value("prefs", DEFAULTS)

  const read = () => {
    const value = pref.Get() || {}
    const theme = THEMES.some((t) => t.id === value.theme) ? value.theme : DEFAULTS.theme
    const opacity = OPACITIES.includes(value.opacity) ? value.opacity : DEFAULTS.opacity
    return { theme, opacity, paused: Boolean(value.paused) }
  }
  const write = (patch) => pref.Set({ ...read(), ...patch })
  const current = () => THEMES.find((t) => t.id === read().theme) || THEMES[0]

  function renderPicker(view) {
    const state = read()
    return view.Memo("picker", `${pref.Version()}`, () =>
      ui.col({ gap: 12, pad: 4 }, [
        ui.text("Theme", { size: 12, color: "text-weak" }),
        ui.select({
          value: state.theme,
          options: THEMES.map((t) => ({ value: t.id, label: t.name })),
          onChange: (event) => write({ theme: event.value }),
        }),
        ui.text("Opacity", { size: 12, color: "text-weak" }),
        ui.select({
          value: String(state.opacity),
          options: OPACITIES.map((o) => ({ value: String(o), label: `${Math.round(o * 100)}%` })),
          onChange: (event) => write({ opacity: Number(event.value) }),
        }),
        ui.row({ justify: "between", align: "center" }, [
          ui.text("Pause animation", { size: 12 }),
          ui.switch({
            checked: state.paused,
            onChange: (event) => write({ paused: Boolean(event.checked) }),
          }),
        ]),
        ui.row({ justify: "end" }, [
          ui.button({ text: "Done", variant: "primary", onPress: () => Dialog.Close() }),
        ]),
      ]),
    )
  }

  ctx.AddDialog({
    id: "picker",
    title: "ASCII Wallpaper",
    size: "normal",
    render: (view) => renderPicker(view),
  })

  ctx.AddCommand({
    id: "pick",
    title: "ASCII Wallpaper: Pick theme",
    description: "Choose an animated ASCII wallpaper and its opacity",
    keywords: "wallpaper ascii background theme",
    bind: "mod+alt+w",
    run: () => Dialog.Open("picker"),
  })

  ctx.AddSetting({
    id: "wallpaper",
    title: "ASCII Wallpaper",
    description: "Pick a theme and adjust opacity",
    render: (view) =>
      view.Memo("setting", `${pref.Version()}`, () =>
        ui.row({ gap: 8, align: "center" }, [
          ui.text(current().name, { size: 12, color: "text-weak" }),
          ui.button({ text: "Change...", size: "small", onPress: () => Dialog.Open("picker") }),
        ]),
      ),
  })

  ctx.AddSlot({
    id: "wallpaper",
    at: "window.overlay",
    order: 0,
    render: (view) => {
      const state = read()
      return view.Memo("wallpaper", `${pref.Version()}`, () =>
        ui.video({
          src: current().file,
          pin: { top: 0, left: 0, right: 0, bottom: 0 },
          fit: "cover",
          opacity: state.opacity,
          playing: !state.paused,
          muted: true,
          loop: true,
        }),
      )
    },
  })
})
