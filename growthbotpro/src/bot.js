const { Client, GatewayIntentBits, Events, Partials } = require('discord.js');
const db = require('./db');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.GuildMember, Partials.User]
});

client.once(Events.ClientReady, (c) => {
  console.log(`✅ GrowthBot Pro online as ${c.user.tag}`);
});

client.on(Events.GuildMemberAdd, async (member) => {
  const guildId = member.guild.id;
  const username = member.user.username;
  const serverName = member.guild.name;

  console.log(`👤 ${username} joined ${serverName} (${guildId})`);

  const watchers = db.getUsersWatchingGuild(guildId);

  if (!watchers.length) {
    console.log(`⏭️ No watchers for guild ${guildId}`);
    return;
  }

  console.log(`📨 Notifying ${watchers.length} watcher(s)...`);

  for (const watcher of watchers) {
    try {
      const discordUser = await client.users.fetch(watcher.discordId);
      await discordUser.send(
        `**${username}**\nhas joined the server: **${serverName}**\n\nClick or tap and hold on the username to copy it`
      );
      console.log(`✅ Notified ${watcher.email} about ${username}`);

      db.addLog({
        userId: watcher.id,
        username,
        discordUserId: member.user.id,
        guildId,
        guildName: serverName
      });
    } catch (err) {
      console.error(`❌ Failed to notify ${watcher.email}: ${err.message}`);
    }
  }
});

client.on('error', err => console.error('Discord error:', err));

async function startBot() {
  await client.login(process.env.DISCORD_TOKEN);
}

module.exports = { client, startBot };
