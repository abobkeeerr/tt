const { 
    Client, 
    GatewayIntentBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    PermissionFlagsBits, 
    ChannelType, 
    StringSelectMenuBuilder
} = require('discord.js');
const fs = require('fs');
const dotenv = require('dotenv');

// تحميل متغيرات البيئة
dotenv.config();

// --- إعدادات عامة ---
const EMBED_COLOR = '#bc1215';
const DATA_FILE = './tickets.json';

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences // إضافة هذا النطاق لتتبع انضمام الأعضاء
    ]
});

// قاعدة بيانات بسيطة لتخزين معلومات التذاكر
let ticketData = {};
let ticketCounter = 0;
let activeTickets = new Map();

// وظائف لحفظ وتحميل البيانات
function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
            ticketData = data.ticketData || {};
            ticketCounter = data.ticketCounter || 0;
            
            console.log('جاري إعادة بناء قائمة التذاكر النشطة...');
            for (const channelId in ticketData) {
                const ticket = ticketData[channelId];
                if (ticket && ticket.ownerId && !ticket.isClosed) {
                    if (typeof ticket.createdAt === 'string') {
                        ticket.createdAt = new Date(ticket.createdAt);
                    }
                    activeTickets.set(ticket.ownerId, channelId);
                }
            }
            console.log(`تم بناء قائمة بـ ${activeTickets.size} تذكرة نشطة.`);
            console.log('تم تحميل بيانات التذاكر بنجاح.');
        } else {
            console.log('ملف التذاكر غير موجود، سيتم إنشاء واحد جديد.');
        }
    } catch (error) {
        console.error('خطأ في تحميل بيانات التذاكر:', error);
    }
}

function saveData() {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify({ ticketData, ticketCounter }, null, 2));
    } catch (error) {
        console.error('خطأ في حفظ بيانات التذاكر:', error);
    }
}

// تحميل معلومات الأقسام من ملف .env
const categories = [];
for (let i = 1; i <= 6; i++) {
    const categoryId = process.env[`CATEGORY_${i}_ID`];
    if (categoryId) {
        categories.push({
            id: categoryId,
            name: process.env[`CATEGORY_${i}_NAME`] || `قسم ${i}`,
            description: process.env[`CATEGORY_${i}_DESCRIPTION`] || 'وصف القسم',
            emoji: process.env[`CATEGORY_${i}_EMOJI`] || '📋',
            adminRoleId: process.env[`CATEGORY_${i}_ADMIN_ROLE_ID`]
        });
    }
}

// تحميل معلومات عامة
const logsChannelId = process.env.LOGS_CHANNEL_ID;
const transcriptChannelId = process.env.TRANSCRIPT_CHANNEL_ID;
const supportRoleId = process.env.SUPPORT_ROLE_ID;
const mainMenuMessageId = process.env.MAIN_MENU_MESSAGE_ID;
const mainMenuChannelId = process.env.MAIN_MENU_CHANNEL_ID;
const bannerUrl = process.env.BANNER_URL || 'https://example.com/banner.png';
const imageUrl = process.env.IMAGE_URL || 'https://example.com/image.png';
const welcomeChannelId = process.env.WELCOME_CHANNEL_ID; // إضافة قناة الترحيب

// إنشاء قائمة التذاكر عند تشغيل البوت
function createTicketMenu() {
    const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle('Elite System - Ticket Rules')
        .setDescription('في حال فتح تذكرة في قسم خاطئ سيتم غلق التذكرة\n\n**- R.1** افتح تذكرة في القسم الصحيح \ في حال عدم وجود قسم لمشكلتك افتح في قسم \n **[ Technical Support ]**  \n**- R.2** يجب عليك مراجعه \[ القوانين](https://discord.com/channels/1410313899533930538/1438855150902181898) \n**- R.3** يمنع استخدام الالفاظ المشينه داخل التذاكر \[ تايم **24** ساعه ] \n**- R.4** يمنع فتح التذكرة للاستهبال ')
        .setImage(bannerUrl)
        .setThumbnail(imageUrl)
        .setTimestamp();

    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_ticket_category')
        .setPlaceholder('اختر القسم المطلوب')
        .addOptions(
            ...categories.map(category => ({
                label: category.name,
                description: category.description,
                value: category.id,
                emoji: category.emoji,
            })),
            {
                label: 'Reset Menu',
                description: 'اعادة تعيين القائمة',
                value: 'reset_menu_action',
                emoji: '<:rest:1439529327770472594>',
            }
        );

    const row = new ActionRowBuilder().addComponents(selectMenu);

    return { embed, row };
}

// وظيفة لإرسال رسالة الترحيب
async function sendWelcomeMessage(member) {
    const welcomeEmbed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle(`Welcome ${member.user.username}`)
        .setDescription(`Welcome To **Elite Community**\n\n${member.toString()}\n**Here is The Ticket For Any Help**\nhttps://discord.com/channels/1410313899533930538/1418573914061279313`)
        .setFooter({ text: `today at ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}` })
        .setTimestamp();

    try {
        // إرسال رسالة ترحيب في الخاص للعضو الجديد
        // --- تعديل هنا: إضافة المنشن فوق الايمبد ---
        await member.send({ content: member.toString(), embeds: [welcomeEmbed] });
        console.log(`تم إرسال رسالة ترحيب خاصة لـ ${member.user.tag}`);
    } catch (error) {
        console.error(`لم أتمكن من إرسال رسالة خاصة لـ ${member.user.tag}: ${error}`);
    }

    // إرسال رسالة ترحيب في قناة الترحيب
    if (welcomeChannelId) {
        try {
            const welcomeChannel = await client.channels.fetch(welcomeChannelId);
            if (welcomeChannel) {
                // --- تعديل هنا: إضافة المنشن فوق الايمبد ---
                await welcomeChannel.send({ content: member.toString(), embeds: [welcomeEmbed] });
                console.log(`تم إرسال رسالة ترحيب في قناة الترحيب لـ ${member.user.tag}`);
            }
        } catch (error) {
            console.error(`لم أتمكن من إرسال رسالة ترحيب في القناة: ${error}`);
        }
    }
}

client.once('ready', async () => {
    console.log(`تم تسجيل الدخول كـ ${client.user.tag}`);
    loadData();
    
    const { embed, row } = createTicketMenu();
    
    try {
        const channel = await client.channels.fetch(mainMenuChannelId);
        if (channel) {
            try {
                const message = await channel.messages.fetch(mainMenuMessageId);
                await message.edit({ embeds: [embed], components: [row] });
            } catch (error) {
                const message = await channel.send({ embeds: [embed], components: [row] });
                fs.appendFileSync('.env', `\nMAIN_MENU_MESSAGE_ID=${message.id}`);
            }
        }
    } catch (error) {
        console.error('خطأ في تحديث قائمة التذاكر:', error);
    }
});

// حدث انضمام عضو جديد
client.on('guildMemberAdd', async (member) => {
    console.log(`عضو جديد انضم للسيرفر: ${member.user.tag}`);
    await sendWelcomeMessage(member);
});

// معالجة التفاعلات
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isStringSelectMenu() || interaction.customId !== 'select_ticket_category') return;

    await interaction.deferReply({ ephemeral: true });

    const selectedValue = interaction.values[0];

    if (selectedValue === 'reset_menu_action') {
        return interaction.editReply({ content: 'تم إعادة تعيين القائمه' });
    }

    if (activeTickets.has(interaction.user.id)) {
        const existingTicketChannelId = activeTickets.get(interaction.user.id);
        const existingTicketChannel = await interaction.guild.channels.fetch(existingTicketChannelId).catch(() => null);
        if (existingTicketChannel) {
            return interaction.editReply({ 
                content: `لديك تذكرة نشطة بالفعل ${existingTicketChannel.toString()}`, 
            });
        } else {
            activeTickets.delete(interaction.user.id);
        }
    }

    const categoryId = selectedValue;
    const category = categories.find(c => c.id === categoryId);
    
    if (!category) {
        return interaction.editReply({ content: 'قسم غير صالح.' });
    }

    await handleTicketCreation(interaction, category);
});

// معالجة أوامر الرسائل
client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!message.channel) return;

    const channelNameParts = message.channel.name.split('-');
    const lastPart = channelNameParts[channelNameParts.length - 1];
    if (!/^\d+$/.test(lastPart)) return;

    const member = await message.guild.members.fetch(message.author.id);
    const isAdmin = member.permissions.has(PermissionFlagsBits.Administrator);
    
    const ticketCategory = categories.find(cat => cat.id === message.channel.parentId);
    const categoryAdminRoleId = ticketCategory ? ticketCategory.adminRoleId : null;
    const isCategoryAdmin = categoryAdminRoleId ? member.roles.cache.has(categoryAdminRoleId) : false;

    const args = message.content.trim().split(/ +/);
    const command = args.shift().toLowerCase();

    const ticketInfo = ticketData[message.channel.id];

    // --- منطق التذاكر المغلقة ---
    if (ticketInfo && ticketInfo.isClosed) {
        // الأوامر المسموح بها في التذاكر المغلقة
        if (command === '-open') {
            if (!isAdmin && !isCategoryAdmin) {
                return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('⛔ هذا الأمر متاح للأدارة فقط.')] });
            }
            await handleTicketReopen(message);
            return;
        }

        if (command === '-ri') {
            if (!isAdmin && !isCategoryAdmin) {
                return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('⛔ هذا الأمر متاح للأدارة فقط.')] });
            }
            await handleTicketInfo(message);
            return;
        }

        // الأوامر التي تظهر رسالة الخطأ المحددة
        if (['-come', '-name', '-cr'].includes(command)) {
            return message.reply({ 
                embeds: [new EmbedBuilder()
                    .setColor(EMBED_COLOR)
                    .setDescription(`هذه التذكرة مغلقه. قم بفتحها عن طريق امر \`-open\` ثم استخدم الامر \`${command}\``)
                ] 
            });
        }

        // تجاهل جميع الرسائل والأوامر الأخرى
        return;
    }

    // --- منطق التذاكر المفتوحة ---
    // إذا كانت التذكرة مفتوحة، تابع معالجة الأوامر العادية

    if (command === '-cr' || command === '-name' || command === '-come' || command === '-ri') {
        if (!isAdmin && !isCategoryAdmin) {
            return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('⛔ هذا الأمر متاح للأدارة فقط.')] });
        }
    }

    if (command === '-cr') {
        const reason = args.join(' ');
        if (!reason) {
            return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('الرجاء كتابة سبب الإغلاق. مثال: `-cr انتهى الطلب`')] });
        }
        await handleTicketClose(message, reason);
    } else if (command === '-name') {
        const newName = args.join(' ');
        if (!newName) {
            return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('الرجاء تحديد اسم جديد للتذكرة.')] });
        }
        await handleTicketRename(message, newName);
    } else if (command === '-come') {
        await handleTicketCome(message);
    } else if (command === '-ri') {
        await handleTicketInfo(message);
    } else if (command === '-open') {
        if (!isAdmin && !isCategoryAdmin) {
            return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('⛔ هذا الأمر متاح للأدارة فقط.')] });
        }
        // هذا الأمر يعمل أيضاً على التذاكر المفتوحة كإجراء احتياطي
        await handleTicketReopen(message);
    }
});

// وظيفة لإنشاء تذكرة جديدة (تم تحديثها)
async function handleTicketCreation(interaction, category) {
    ticketCounter++;
    const ticketId = String(ticketCounter).padStart(4, '0');
    const channelName = ticketId;

    const guild = interaction.guild;
    const supportRole = guild.roles.cache.get(supportRoleId);

    // 1. إنشاء القناة في القسم الصحيح
    const ticketChannel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: category.id,
    });

    // 2. مزامنة الصلاحيات مع القسم الأصل
    await ticketChannel.lockPermissions();

    // 3. إضافة صلاحيات خاصة لصاحب التذكرة
    await ticketChannel.permissionOverwrites.create(interaction.user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
    });

    activeTickets.set(interaction.user.id, ticketChannel.id);

    ticketData[ticketChannel.id] = {
        ownerId: interaction.user.id,
        category: category,
        createdAt: new Date(),
        ticketId: ticketId,
        isClosed: false,
    };
    saveData();

    const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle('A.Lancaster Ticket System')
        .setDescription(`برجاء عدم إزعاج الإدارة عن طريق المنشن المتكرر`)
        .addFields(
            { name: 'Ticket Section', value: category.name, inline: true },
            { name: 'Ticket Owner', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Owner User', value: interaction.user.username, inline: true },
            { name: 'Owner ID', value: interaction.user.id, inline: true }
        )
        .setTimestamp();

    // <-- تعديل هنا: إنشاء الرسالة مع المنشن المطلوب
    let initialMessageContent = '';
    if (supportRole) {
        initialMessageContent = `${supportRole.toString()} - ${interaction.user.toString()}`;
    } else {
        console.warn(`رتبة الدعم بال ID ${supportRoleId} لم يتم العثور عليها. يرجى التحقق من ملف .env`);
        initialMessageContent = interaction.user.toString();
    }

    await ticketChannel.send({ content: initialMessageContent, embeds: [embed] });

    await interaction.editReply({ content: `تم فتح تذكرتك بنجاح ${ticketChannel.toString()}` });

    const logsChannel = await client.channels.fetch(logsChannelId);
    if (logsChannel) {
        const logEmbed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle('System Logs - Ticket Created')
            .setDescription('New Ticket Created - تم إنشاء تذكرة جديدة')
            .addFields(
                { name: 'Ticket', value: ticketChannel.toString(), inline: true },
                { name: 'Ticket Owner', value: `<@${interaction.user.id}>`, inline: true },
                { name: 'Owner User', value: interaction.user.username, inline: true },
                { name: 'Owner ID', value: interaction.user.id, inline: true }
            )
            .setTimestamp();
        logsChannel.send({ embeds: [logEmbed] });
    }
}

// وظيفة لإغلاق التذكرة
async function handleTicketClose(message, reason) {
    const ticketChannel = message.channel;
    const ticketInfo = ticketData[ticketChannel.id];

    if (!ticketInfo) {
        return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('❌ لا يمكن العثور على معلومات هذه التذكرة. قد يكون البوت قد أُعيد تشغيله أثناء فتح التذكرة.')] });
    }

    const moderator = message.member;
    const owner = await client.users.fetch(ticketInfo.ownerId).catch(() => null);
    const messages = await ticketChannel.messages.fetch({ limit: 100 });
    const transcriptContent = messages.map(m => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}`).reverse().join('\n');
    const transcriptBuffer = Buffer.from(transcriptContent, 'utf-8');
    const transcriptFileName = `transcript-${ticketChannel.name}.txt`;

    const closeEmbed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle('Ticket Closed - تم اغلاق تذكرتك')
        .setDescription('تم غلق تذكرتك من قبل الاداره')
        .addFields(
            { name: 'السبب', value: reason, inline: false },
            { name: 'الاداري اللي غلق التذكرة', value: moderator.toString(), inline: true },
            { name: 'وقت فتح التذكرة', value: `<t:${Math.floor(ticketInfo.createdAt.getTime() / 1000)}:R>`, inline: true },
            { name: 'وقت اغلاق التذكرة', value: `<t:${Math.floor(Date.now() / 1000)}:f>`, inline: true }
        )
        .setTimestamp();

    const transcriptEmbed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle('Ticket Transcript')
        .addFields(
            { name: 'Owner', value: owner ? owner.toString() : 'N/A', inline: true },
            { name: 'Owner User', value: owner ? owner.username : 'N/A', inline: true },
            { name: 'Owner ID', value: ticketInfo.ownerId, inline: true },
            { name: 'Closed BY', value: moderator.toString(), inline: true },
            { name: 'يوزر اللي قفل التكت', value: moderator.user.username, inline: true },
            { name: 'ايدي اللي قفل التكت', value: moderator.id, inline: true },
            { name: 'CLOSE REASON', value: reason, inline: false }
        )
        .setTimestamp();

    await ticketChannel.send({ files: [{ attachment: transcriptBuffer, name: transcriptFileName }] });
    await ticketChannel.send({ embeds: [closeEmbed] });

    if (owner) {
        try {
            await owner.send({ files: [{ attachment: transcriptBuffer, name: transcriptFileName }] });
            await owner.send({ embeds: [closeEmbed] });
        } catch (err) {
            console.error(`Could not send DM to ${owner.tag}: ${err}`);
        }
    }

    const transcriptChannel = await client.channels.fetch(transcriptChannelId);
    if (transcriptChannel) {
        await transcriptChannel.send({ 
            embeds: [transcriptEmbed],
            files: [{ attachment: transcriptBuffer, name: transcriptFileName }]
        });
    }

    const logsChannel = await client.channels.fetch(logsChannelId);
    if (logsChannel) {
        const logEmbed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle('System Logs - Ticket Closed')
            .setDescription('Ticket Closed - تم غلق تذكرة')
            .addFields(
                { name: 'Responsibble Moderator', value: `<@${message.author.id}>`, inline: true },
                { name: 'Responsibble Moderator ID', value: message.author.id, inline: true },
                { name: 'Close Reason', value: reason, inline: true },
                { name: 'Ticket', value: ticketChannel.toString(), inline: true },
                { name: 'Ticket Owner', value: `<@${ticketInfo.ownerId}>`, inline: true },
                { name: 'Ticket Owner ID', value: ticketInfo.ownerId, inline: true }
            )
            .setTimestamp();
        logsChannel.send({ embeds: [logEmbed] });
    }

    const closedCategoryId = process.env.CLOSED_CATEGORY_ID;
    if (closedCategoryId) {
        await ticketChannel.setParent(closedCategoryId);
        // مزامنة الصلاحيات مع قسم التذاكر المغلقة
        await ticketChannel.lockPermissions();
    }
    
    activeTickets.delete(ticketInfo.ownerId);
    
    ticketInfo.isClosed = true;
    saveData();
}

// وظيفة لتغيير اسم التذكرة
async function handleTicketRename(message, newName) {
    const ticketChannel = message.channel;
    const ticketInfo = ticketData[ticketChannel.id];

    if (!ticketInfo) {
        return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('❌ لا يمكن العثور على معلومات هذه التذكرة.')] });
    }

    const finalName = `${newName}-${ticketInfo.ticketId}`;
    const oldName = ticketChannel.name;
    await ticketChannel.setName(finalName);

    const logsChannel = await client.channels.fetch(logsChannelId);
    if (logsChannel) {
        const logEmbed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle('System Logs - Ticket Renamed')
            .setDescription('Ticket Renamed By Staff')
            .addFields(
                { name: 'Responsibble Moderator', value: `<@${message.author.id}>`, inline: true },
                { name: 'Responsibble Moderator ID', value: message.author.id, inline: true },
                { name: 'Ticket', value: ticketChannel.toString(), inline: true },
                { name: 'Ticket Owner', value: `<@${ticketInfo.ownerId}>`, inline: true },
                { name: 'Ticket Owner ID', value: ticketInfo.ownerId, inline: true }
            )
            .setTimestamp();
        logsChannel.send({ embeds: [logEmbed] });
    }

    await message.reply(`تم تغيير اسم القناة من \`${oldName}\` إلى \`${finalName}\``);
}

// وظيفة لإعادة فتح التذكرة
async function handleTicketReopen(message) {
    const ticketChannel = message.channel;
    const ticketInfo = ticketData[ticketChannel.id];

    if (!ticketInfo) {
        return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('❌ لا يمكن العثور على معلومات هذه التذكرة.')] });
    }

    if (!ticketInfo.isClosed) {
        return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('هذه التذكرة مفتوحة بالفعل.')] });
    }

    if (activeTickets.has(ticketInfo.ownerId)) {
        const existingTicketChannelId = activeTickets.get(ticketInfo.ownerId);
        const existingTicketChannel = await message.guild.channels.fetch(existingTicketChannelId).catch(() => null);
        if (existingTicketChannel) {
            return message.reply({ 
                content: `هذا الشخص لديه تذكرة نشطة بالفعل ${existingTicketChannel.toString()}`, 
            });
        }
    }

    await ticketChannel.setParent(ticketInfo.category.id);
    // مزامنة الصلاحيات مع القسم الأصلي
    await ticketChannel.lockPermissions();
    // إعادة صلاحية الكتابة لصاحب التذكرة
    await ticketChannel.permissionOverwrites.edit(ticketInfo.ownerId, { SendMessages: true });

    activeTickets.set(ticketInfo.ownerId, ticketChannel.id);

    ticketInfo.isClosed = false;
    saveData();

    const guild = message.guild;
    const supportRole = guild.roles.cache.get(supportRoleId);

    // <-- تعديل هنا: إنشاء الرسالة مع المنشن المطلوب
    let initialMessageContent = '';
    if (supportRole) {
        initialMessageContent = `${supportRole.toString()} - <@${ticketInfo.ownerId}>`;
    } else {
        console.warn(`رتبة الدعم بال ID ${supportRoleId} لم يتم العثور عليها. يرجى التحقق من ملف .env`);
        initialMessageContent = message.author.toString();
    }

    const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setDescription(`تمت إعادة فتح هذه التذكرة بواسطة <@${message.author.id}>`)
        .setTimestamp();
    await ticketChannel.send({ content: initialMessageContent, embeds: [embed] });

    // <-- تعديل هنا: إصلاح رابط التذكرة في الرسالة الخاصة
    try {
        const owner = await client.users.fetch(ticketInfo.ownerId);
        if (owner) {
            const ticketUrl = `https://discord.com/channels/${guild.id}/${ticketChannel.id}`;
            const dmEmbed = new EmbedBuilder()
                .setColor(EMBED_COLOR)
                .setTitle('Ticket Reopened - تمت إعادة فتح تذكرتك')
                .setDescription(`تمت إعادة فتح تذكرتك\n${ticketUrl}\nبواسطة <@${message.author.id}>.\n\nيرجى مراجعة التذكرة.`)
                .setTimestamp();
            await owner.send({ embeds: [dmEmbed] });
        }
    } catch (error) {
        console.error(`Failed to send DM to ${ticketInfo.ownerId}:`, error);
    }

    const logsChannel = await client.channels.fetch(logsChannelId);
    if (logsChannel) {
        const logEmbed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle('System Logs - Ticket ReOpened')
            .setDescription('Ticket ReOpened - تم اعاده فتح التذكرة')
            .addFields(
                { name: 'Responsibble Moderator', value: `<@${message.author.id}>`, inline: true },
                { name: 'Responsibble Moderator ID', value: message.author.id, inline: true },
                { name: 'Ticket', value: ticketChannel.toString(), inline: true },
                { name: 'Ticket Owner', value: `<@${ticketInfo.ownerId}>`, inline: true },
                { name: 'Ticket Owner ID', value: ticketInfo.ownerId, inline: true }
            )
            .setTimestamp();
        logsChannel.send({ embeds: [logEmbed] });
    }
}

// وظيفة جديدة لاستدعاء العضو مع إضافة السجلات
async function handleTicketCome(message) {
    const ticketChannel = message.channel;
    const ticketInfo = ticketData[ticketChannel.id];

    if (!ticketInfo) {
        return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('❌ لا يمكن العثور على معلومات هذه التذكرة.')] });
    }

    try {
        const owner = await client.users.fetch(ticketInfo.ownerId);
        
        const embed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle('تنبيه - تئكرتك في وضع اهمال')
            .setDescription(`مرحباً <@${ticketInfo.ownerId}>\nتم استدعائك في تذكرتك في سيرفر **${message.guild.name}**\n\nيرجى الاجابه في اسرع وقت`)
            .addFields({ name: 'التذكرة', value: `${ticketChannel.toString()}` })
            .setFooter({ text: `${message.guild.name} | ${new Date().toLocaleString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}` })
            .setTimestamp();

        await owner.send({ embeds: [embed] });
        
        await message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription(`✅ تم إرسال التنبيه بنجاح إلى <@${ticketInfo.ownerId}>`)] });

    } catch (error) {
        console.error(`Failed to send DM to ${ticketInfo.ownerId}:`, error);
        await message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription(`❌ لم أتمكن من إرسال رسالة إلى <@${ticketInfo.ownerId}>. قد تكون رسائله الخاصة مغلقة.`)] });
    }

    const logsChannel = await client.channels.fetch(logsChannelId);
    if (logsChannel) {
        const logEmbed = new EmbedBuilder()
            .setColor(EMBED_COLOR)
            .setTitle('System Logs - Command Used [ -come ]')
            .setDescription('تم استخدام أمر استدعاء العضو')
            .addFields(
                { name: 'Responsibble Moderator', value: `<@${message.author.id}>`, inline: true },
                { name: 'Responsibble Moderator ID', value: message.author.id, inline: true },
                { name: 'Ticket', value: ticketChannel.toString(), inline: true },
                { name: 'Ticket Owner', value: `<@${ticketInfo.ownerId}>`, inline: true },
                { name: 'Ticket Owner ID', value: ticketInfo.ownerId, inline: true }
            )
            .setTimestamp();
        logsChannel.send({ embeds: [logEmbed] });
    }
}

// وظيفة جديدة لعرض معلومات التذكرة
async function handleTicketInfo(message) {
    const ticketChannel = message.channel;
    const ticketInfo = ticketData[ticketChannel.id];

    if (!ticketInfo) {
        return message.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('❌ لا يمكن العثور على معلومات هذه التذكرة.')] });
    }

    const owner = await client.users.fetch(ticketInfo.ownerId).catch(() => null);

    const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle('Ticket Information - معلومات التذكرة')
        .addFields(
            { name: 'Ticket Section', value: ticketInfo.category.name, inline: true },
            { name: 'Ticket', value: ticketChannel.name, inline: true },
            { name: 'Owner', value: owner ? owner.toString() : 'N/A', inline: true },
            { name: 'Owner User', value: owner ? owner.username : 'N/A', inline: true },
            { name: 'Owner ID', value: ticketInfo.ownerId, inline: true }
        )
        .setTimestamp();

    await message.reply({ embeds: [embed] });
}

client.login(process.env.TOKEN);