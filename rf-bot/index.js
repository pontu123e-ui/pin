import express from "express";
import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";

const PORT = process.env.PORT || 3000;
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID;
const API_KEY = process.env.API_KEY || "ganti-rahasia-kamu";

const app = express();
app.use(express.json());

const state = {
  unit: "RF-1",
  enabled: true,
  alive: false,
  ramFree: "-",
  ramTotal: "-",
  lastReason: "Menunggu laporan pertama dari RF...",
  lastSeen: null,
  targetLink: "roblox://placeID=0",
  pendingAction: null,
  panelMessageId: null,
};

function formatLastSeen() {
  if (!state.lastSeen) return "belum pernah";
  const diffSec = Math.floor((Date.now() - state.lastSeen) / 1000);
  if (diffSec < 60) return `${diffSec} detik lalu`;
  return `${Math.floor(diffSec / 60)} menit lalu`;
}

function buildPanel() {
  const isOffline = !state.lastSeen || Date.now() - state.lastSeen > 120_000;
  const statusText = isOffline
    ? "RF tidak menjawab"
    : state.alive
      ? "Roblox berjalan"
      : "Roblox tertutup / DC";

  const color = isOffline ? 0x95a5a6 : state.alive ? 0x2ecc71 : 0xe74c3c;

  const embed = new EmbedBuilder()
    .setTitle("Bot Redfinger Monitor")
    .setColor(color)
    .setDescription(
      [
        `**${state.unit}**`,
        `Status: **${statusText}**`,
        `Mode Auto: **${state.enabled ? "ON" : "OFF"}**`,
        `RAM: **${state.ramFree} / ${state.ramTotal}**`,
        `Info: ${state.lastReason}`,
        `Target Link: ${state.targetLink}`,
        `Last Ping: ${formatLastSeen()}`,
      ].join("\n")
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("rf_on").setLabel("ON / Rejoin").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("rf_off").setLabel("OFF").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("rf_status").setLabel("Status").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("rf_link").setLabel("Set Link").setStyle(ButtonStyle.Primary)
  );

  return { embeds: [embed], components: [row] };
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

async function sendOrUpdatePanel(interaction = null) {
  const payload = buildPanel();
  if (interaction) {
    if (interaction.isButton()) return interaction.update(payload);
    return interaction.reply({ ...payload, ephemeral: false });
  }

  if (!CHANNEL_ID) return;
  try {
    const channel = await client.channels.fetch(CHANNEL_ID);
    if (!channel?.isTextBased()) return;

    if (state.panelMessageId) {
      const msg = await channel.messages.fetch(state.panelMessageId).catch(() => null);
      if (msg) {
        await msg.edit(payload);
        return;
      }
    }
    const sent = await channel.send(payload);
    state.panelMessageId = sent.id;
  } catch (err) {
    console.error("Gagal update panel:", err.message);
  }
}

client.on("interactionCreate", async (interaction) => {
  if (interaction.isButton()) {
    if (interaction.customId === "rf_on") {
      state.enabled = true;
      state.pendingAction = "rejoin";
      state.lastReason = `ON / Rejoin ditekan oleh ${interaction.user.username}`;
      await sendOrUpdatePanel(interaction);
    } else if (interaction.customId === "rf_off") {
      state.enabled = false;
      state.pendingAction = "off";
      state.lastReason = `OFF ditekan oleh ${interaction.user.username}`;
      await sendOrUpdatePanel(interaction);
    } else if (interaction.customId === "rf_status") {
      await sendOrUpdatePanel(interaction);
    } else if (interaction.customId === "rf_link") {
      const modal = new ModalBuilder()
        .setCustomId("modal_set_link")
        .setTitle("Set Target Link Map");

      const input = new TextInputBuilder()
        .setCustomId("target_link_input")
        .setLabel("Masukkan link Roblox / placeID")
        .setStyle(TextInputStyle.Short)
        .setValue(state.targetLink)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(input));
      await interaction.showModal(modal);
    }
  } else if (interaction.isModalSubmit() && interaction.customId === "modal_set_link") {
    state.targetLink = interaction.fields.getTextInputValue("target_link_input").trim();
    state.lastReason = `Link diubah oleh ${interaction.user.username}`;
    await sendOrUpdatePanel();
    await interaction.reply({ content: "Link target berhasil diperbarui.", ephemeral: true });
  }
});

client.once("ready", async () => {
  console.log(`Bot login sebagai ${client.user.tag}`);
  await sendOrUpdatePanel();
});

app.get("/", (_req, res) => res.send("RF Monitor Bot OK"));

app.post("/report", async (req, res) => {
  if (req.headers["x-api-key"] !== API_KEY) {
    return res.status(401).json({ error: "unauthorized" });
  }

  const { alive, ramFree, ramTotal, reason } = req.body || {};
  const wasAlive = state.alive;

  state.alive = Boolean(alive);
  if (ramFree) state.ramFree = String(ramFree);
  if (ramTotal) state.ramTotal = String(ramTotal);
  if (reason) state.lastReason = String(reason);
  state.lastSeen = Date.now();

  if (wasAlive && !state.alive && CHANNEL_ID) {
    try {
      const ch = await client.channels.fetch(CHANNEL_ID);
      if (ch?.isTextBased()) {
        await ch.send(`🔴 **${state.unit}:** Roblox tertutup / disconnect. Alasan: ${state.lastReason}`);
      }
    } catch {}
  }

  await sendOrUpdatePanel();
  return res.json({
    ok: true,
    enabled: state.enabled,
    targetLink: state.targetLink,
    action: state.pendingAction,
  });
});

app.get("/command", (req, res) => {
  if (req.headers["x-api-key"] !== API_KEY) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const action = state.pendingAction;
  state.pendingAction = null;
  return res.json({
    enabled: state.enabled,
    action,
    targetLink: state.targetLink,
  });
});

app.listen(PORT, () => console.log(`HTTP server jalan di port ${PORT}`));
client.login(DISCORD_TOKEN);
