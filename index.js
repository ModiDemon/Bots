const { Client, Intents, Collection, MessageEmbed, MessageActionRow, MessageButton, Modal, TextInputComponent } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config.json'); 
const axios = require('axios'); 


const client = new Client({
    intents: [Intents.FLAGS.GUILDS, Intents.FLAGS.GUILD_MESSAGES, Intents.FLAGS.DIRECT_MESSAGES],
    partials: ['CHANNEL']
});
client.commands = new Collection();


const pricePerUnit = config.pricePerUnit;
const targetChannelId = config.guildId;
const ALLOWED_ROLE_ID = config.allowedRoleId;
const RECEIPT_CHANNEL_ID = config.receiptChannelId;
const NOTIFICATION_CHANNEL_ID = config.notificationChannelId;
const WEBHOOK_URL = config.webhookUrl;
const userPaymentMethods = new Map(); 


const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    client.commands.set(command.data.name, command);
}

const getAvailableQuantity = () => {
    return new Promise((resolve, reject) => {
        const filePath = path.join(__dirname, 'stock', 'nitro.txt');
        fs.readFile(filePath, 'utf8', (err, data) => {
            if (err) {
                reject('Error reading file');
            } else {
                
                const lines = data.split('\n').filter(line => line.trim() !== '');
                const availableQuantity = lines.length;

                
                resolve(availableQuantity);
            }
        });
    });
};

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId === 'stock_button') {
        try {
            const availableQuantity = await getAvailableQuantity();

            const stockEmbed = new MessageEmbed()
            .setTitle('Nitro Stock <:box1:1262684668839465042>')
            .setDescription(`**الكمية المتوفرة حاليًا: \`${availableQuantity}\`**`)
                .setColor(86440)
                .setImage(config.imageUrl)
                .setThumbnail(config.thumbnailUrl);

            await interaction.reply({ embeds: [stockEmbed], ephemeral: true });
        } catch (error) {
            console.error('Error fetching stock quantity:', error);
            await interaction.reply({ content: 'حدث خطأ أثناء جلب الكمية المتاحة.', ephemeral: true });
        }
    }
});



client.on('ready', async () => {
    console.log(`Logged In As ${client.user.tag}!`);

    
    const guildId = config.guildId; 
    const guild = await client.guilds.fetch(guildId);

    if (guild) {
        const commands = client.commands.map(command => command.data);
        try {
            await guild.commands.set(commands);
            console.log('The Bot Is Work Now .');
        } catch (error) {
            console.error('Error registering commands:', error);
        }
    } else {
        console.log('Guild not found');
    }
});

client.on('interactionCreate', async interaction => {
    try {
        if (interaction.isCommand()) {
            const command = client.commands.get(interaction.commandName);
            if (command) {
                await command.execute(interaction);
            } else {
                console.error(`Command not found: ${interaction.commandName}`);
            }
        } else if (interaction.isButton() || interaction.isModalSubmit()) {
            await handleButtonsAndModals(interaction);
        }
    } catch (error) {
        console.error('Error processing interaction:', error);
        if (!interaction.replied) {
            await interaction.reply({ content: 'There was an error while processing this interaction!', ephemeral: true });
        }
    }
});

client.login(config.token);

async function handleButtonsAndModals(interaction) {
    if (interaction.isButton()) {
        switch (interaction.customId) {
            case 'buy_button':
                await handleBuyButton(interaction);
                break;
            case 'disagree_button':
                await handleDisagreeButton(interaction);
                break;
            case 'agree_button':
                await handleAgreeButton(interaction);
                break;
            case 'stcpay_button':
            case 'urpay_button':
            case 'alrajhi_button':
            case 'visa_button':
                await handlePaymentMethodButton(interaction, interaction.customId);
                break;
            case 'copy_stcpay':
                await handleCopyStcPayButton(interaction);
                break;
            case 'copy_urpay':
                await handleCopyUrPayButton(interaction);
                break;
            case 'copy_alrajhi':
                await handleCopyAlrajhiButton(interaction);
                break;
            case 'copy_visa':
                await handleCopyVisaButton(interaction);
                break;
        }
    } else if (interaction.isModalSubmit() && interaction.customId === 'buy_modal') {
        await handleBuyModalSubmit(interaction);
    }
}

async function handleBuyButton(interaction) {
    const embed = new MessageEmbed()
        .setColor(86440)
        .setTitle('**يرجى مراجعة قوانين و شروط السيرفر قبل الشراء**')
        .setDescription('**هل توافق على الشروط؟**');

    const row = new MessageActionRow()
        .addComponents(
            new MessageButton()
                .setCustomId('agree_button')
                .setLabel('Yes')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId('disagree_button')
                .setLabel('No')
                .setStyle('DANGER')
        );

    await interaction.reply({
        embeds: [embed],
        components: [row],
        ephemeral: true
    });
}

async function handleDisagreeButton(interaction) {
    const cancelEmbed = new MessageEmbed()
        .setTitle('** # تم الغاء العملية **')
        .setColor(86440);

    await interaction.update({
        content: null,
        embeds: [cancelEmbed],
        components: [],
        ephemeral: true
    });
}

async function handleAgreeButton(interaction) {
    const paymentEmbed = new MessageEmbed()
        .setColor('#0151a8')
        .setTitle('اختر وسيلة الدفع')
        .setDescription('** يرجى اختيار وسيلة الدفع لاتمام العملية . **');

    const paymentRow = new MessageActionRow()
        .addComponents(
            new MessageButton()
                .setCustomId('stcpay_button')
                .setLabel('Stc Pay')
                .setStyle('SECONDARY'),
            new MessageButton()
                .setCustomId('urpay_button')
                .setLabel('Ur Pay')
                .setStyle('SECONDARY'),
            new MessageButton()
                .setCustomId('alrajhi_button')
                .setLabel('Alrajhi')
                .setStyle('SECONDARY'),
           
        );

    await interaction.update({
        embeds: [paymentEmbed],
        components: [paymentRow],
        ephemeral: true
    });
}

async function handlePaymentMethodButton(interaction, method) {
    userPaymentMethods.set(interaction.user.id, method);

    const modal = new Modal()
        .setCustomId('buy_modal')
        .setTitle('Purchase Modal');

    const quantityInput = new TextInputComponent()
        .setCustomId('quantityInput')
        .setLabel('اكتب كمية النيترو')
        .setStyle('SHORT');

    const usernameInput = new TextInputComponent()
        .setCustomId('usernameInput')
        .setLabel('ادخل اسم حسابك البنكي')
        .setStyle('SHORT');

    const firstActionRow = new MessageActionRow().addComponents(quantityInput);
    const secondActionRow = new MessageActionRow().addComponents(usernameInput);
    modal.addComponents(firstActionRow, secondActionRow);

    await interaction.showModal(modal);
}

async function handleBuyModalSubmit(interaction) {
    const quantityStr = interaction.fields.getTextInputValue('quantityInput');
    const username = interaction.fields.getTextInputValue('usernameInput');
    const quantity = parseInt(quantityStr, 10);

    if (isNaN(quantity) || isNaN(pricePerUnit)) {
        console.error('Invalid quantity or pricePerUnit');
        if (!interaction.replied) {
            await interaction.reply({
                content: 'حدث خطأ في حساب السعر. يرجى المحاولة مرة أخرى.',
                ephemeral: true
            });
        }
        return;
    }

    let availableQuantity;
    try {
        availableQuantity = await getAvailableQuantity();
    } catch (error) {
        console.error('Error reading available quantity:', error);
        if (!interaction.replied) {
            await interaction.reply({
                content: 'حدث خطأ في قراءة كمية النيترو المتوفرة.',
                ephemeral: true
            });
        }
        return;
    }

    if (quantity > availableQuantity) {
        await interaction.reply({
            content: null,
            embeds: [
                {
                    title: 'نأسف الكمية المطلوبة غير متوفرة ❌.',
                    description: `**الكمية المطلوبة : \`${quantity}\`**\n**الكمية المتاحة : \`${availableQuantity}\`**`,
                    color: 86440, 
                    image: {
                        url: config.imageUrl 
                    },
                    thumbnail: {
                        url: config.thumbnailUrl 
                    }
                }
            ],
            ephemeral: true
        });
        return;
    }
    
    const totalPrice = quantity * pricePerUnit;
    const paymentMethod = userPaymentMethods.get(interaction.user.id);

    let responseEmbed;
    let copyButton;
    switch (paymentMethod) {
        case 'stcpay_button':
            responseEmbed = new MessageEmbed()
                .setColor('#0151a8')
                .setTitle('تأكيد الشراء')
                .setDescription(`**الرجاء ارسال ايصال الدفع خلال 60 دقيقة في خاص البوت**\n**الرجاء تحويل مبلغ ${totalPrice} ريال الى الحساب التالي:**`)
                .addFields({ name: 'Stc Pay Account:', value: '0542159626' });

            copyButton = new MessageButton()
                .setLabel('نسخ')
                .setStyle('PRIMARY')
                .setCustomId('copy_stcpay');
            break;
        case 'urpay_button':
            responseEmbed = new MessageEmbed()
                .setColor('#0151a8')
                .setTitle('تأكيد الشراء')
                .setDescription(`**الرجاء ارسال ايصال الدفع خلال 60 دقيقة في خاص البوت**\n**الرجاء تحويل مبلغ ${totalPrice} ريال الى الحساب التالي:**`)
                .addFields({ name: 'UrPay Account:', value: 'قريبا' });

            copyButton = new MessageButton()
                .setLabel('نسخ')
                .setStyle('PRIMARY')
                .setCustomId('copy_urpay');
            break;
        case 'alrajhi_button':
            responseEmbed = new MessageEmbed()
                .setColor('#0151a8')
                .setTitle('تأكيد الشراء')
                .setDescription(`**الرجاء ارسال ايصال الدفع خلال 60 دقيقة في خاص البوت**\n**الرجاء تحويل مبلغ ${totalPrice} ريال الى الحساب التالي:**`)
                .addFields({ name: 'Alahli Account:', value: '**يرجى الضغط على زر النسخ لرؤية معلومات الراجحي .**' });

            copyButton = new MessageButton()
                .setLabel('نسخ')
                .setStyle('PRIMARY')
                .setCustomId('copy_alrajhi');
            break;
        case 'visa_button':
            responseEmbed = new MessageEmbed()
                .setColor('#0151a8')
                .setTitle('تأكيد الشراء')
                .setDescription(`**الرجاء ارسال ايصال الدفع خلال 60 دقيقة في خاص البوت**\n**الرجاء تحويل مبلغ ${totalPrice} ريال الى الحساب التالي:**`)
                .addFields({ name: 'Visa Info:', value: '**يرجى الضغط على زر النسخ لرؤية تفاصيل الدفع عن طريق فيزا - ماستر كارد - ابل باي**' });

            copyButton = new MessageButton()
                .setLabel('نسخ')
                .setStyle('PRIMARY')
                .setCustomId('copy_visa');
            break;
        default:
            if (!interaction.replied) {
                await interaction.reply({
                    content: 'يرجى اختيار وسيلة الدفع أولاً.',
                    ephemeral: true
                });
            }
            return;
    }

    if (!interaction.replied) {
        await interaction.reply({
            embeds: [responseEmbed],
            components: [new MessageActionRow().addComponents(copyButton)],
            ephemeral: true
        });
    }

    const receiptData = {
        userId: interaction.user.id,
        quantity: quantity,
        username: username,
        paymentMethod: paymentMethod.split('_')[0], 
        totalPrice: totalPrice,
        startTime: new Date().toISOString()
    };
    saveReceiptData(interaction.user.id, receiptData);

    userPaymentMethods.delete(interaction.user.id);
}


function saveReceiptData(userId, data) {
    const filePath = path.join(__dirname, 'receipts', `${userId}_receipt.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

async function handleCopyStcPayButton(interaction) {
    await interaction.reply({
        content: '0531559916',
        ephemeral: true
    });
}

async function handleCopyUrPayButton(interaction) {
    await interaction.reply({
        content: '0531559916',
        ephemeral: true
    });
}

async function handleCopyAlrajhiButton(interaction) {
    await interaction.reply({
        content: '**Alrajhi Bank:\n\nName: ثامر سالم الراشدي\n\nIBAN Number: ‏‏SA0380000533608016036820\n**',
        ephemeral: true
    });
}

async function handleCopyVisaButton(interaction) {
    await interaction.reply({
        content: '**Visa, Apple Pay, MasterCard\n\nLink: قيد الصيانه **',
        ephemeral: true
    });
}


async function saveReceiptData(userId, data) {
    const receiptsDir = path.join(__dirname, 'receipts');
    if (!fs.existsSync(receiptsDir)) {
        fs.mkdirSync(receiptsDir);
    }
    const filePath = path.join(receiptsDir, `${userId}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data));
}
client.on('messageCreate', async message => {
    if (message.channel.type === 'DM' && !message.author.bot) {
        const receiptAttachment = message.attachments.first();
        const receiptsDir = path.join(__dirname, 'receipts');
        const receiptDataPath = path.join(receiptsDir, `${message.author.id}.json`);

        if (receiptAttachment) {
            if (!fs.existsSync(receiptDataPath)) {
                await message.author.send('لم يتم العثور على بيانات الإيصال، يرجى محاولة إرسال صورة الإيصال مرة أخرى.');
                return;
            }

            const receiptPath = path.join(receiptsDir, receiptAttachment.name);
            const receiptStream = fs.createWriteStream(receiptPath);
            const attachmentURL = receiptAttachment.url;

            try {
                const response = await axios.get(attachmentURL, { responseType: 'stream' });
                response.data.pipe(receiptStream);

                receiptStream.on('finish', async () => {
                    let receiptData;
                    try {
                        receiptData = JSON.parse(fs.readFileSync(receiptDataPath, 'utf-8'));
                    } catch (err) {
                        console.error('Error reading receipt data file:', err);
                        return;
                    }

                    const startTime = new Date(receiptData.startTime);
                    const currentTime = new Date();
                    const timeDiff = (currentTime - startTime) / (1000 * 60); 

                    if (timeDiff > 60) {
                        const expiredEmbed = new MessageEmbed()
                            .setTitle('**تم إلغاء العملية**')
                            .setColor('RED')
                            .setDescription('**لقد انتهت مدة السماح لإرسال صورة الإيصال. لا يمكن قبول الصورة الآن.**');

                        await message.author.send({ embeds: [expiredEmbed] });
                        fs.unlinkSync(receiptPath);
                        fs.unlinkSync(receiptDataPath);
                        return;
                    }

                    receiptData.receiptImage = receiptAttachment.name;
                    fs.writeFileSync(receiptDataPath, JSON.stringify(receiptData));

                    const embed = new MessageEmbed()
                        .setTitle('صورة الإيصال')
                        .setDescription(`**منشن الشخص :** <@${message.author.id}>\n**الكمية المطلوبة : ** \`${receiptData.quantity}\`\n**اسم الحساب البنكي : ** \`${receiptData.username}\`\n**وسيلة الدفع : ** \`${receiptData.paymentMethod}\``)
                        .setColor('#0151a8')
                        .setImage(`attachment://${receiptAttachment.name}`);

                    const row = new MessageActionRow()
                        .addComponents(
                            new MessageButton()
                                .setCustomId(`accept_receipt_${message.author.id}`)
                                .setLabel('قبول')
                                .setStyle('SUCCESS'),
                            new MessageButton()
                                .setCustomId(`reject_receipt_${message.author.id}`)
                                .setLabel('رفض')
                                .setStyle('DANGER')
                        );

                    try {
                        const receiptChannel = await client.channels.fetch(RECEIPT_CHANNEL_ID);
                        await receiptChannel.send({
                            embeds: [embed],
                            components: [row],
                            files: [receiptPath]
                        });

                        fs.unlinkSync(receiptPath);
                    } catch (err) {
                        console.error('Error sending receipt to channel:', err);
                    }
                });
            } catch (err) {
                console.error('Error downloading receipt image:', err);
            }
        } else {
            if (fs.existsSync(receiptDataPath)) {
                const receiptData = JSON.parse(fs.readFileSync(receiptDataPath, 'utf-8'));
                const startTime = new Date(receiptData.startTime);
                const currentTime = new Date();
                const timeDiff = (currentTime - startTime) / (1000 * 60); 

                if (timeDiff > 60) {
                    const expiredEmbed = new MessageEmbed()
                        .setTitle('**تم إلغاء العملية**')
                        .setColor('RED')
                        .setDescription('**لقد انتهت مدة السماح لإرسال صورة الإيصال. لا يمكن قبول الصورة الآن.**');

                    await message.author.send({ embeds: [expiredEmbed] });
                    fs.unlinkSync(receiptDataPath);
                }
            }
        }
    }
});




client.on('interactionCreate', async interaction => {
    if (
        interaction.isButton() && 
        interaction.customId && 
        (interaction.customId.startsWith('accept_receipt_') || interaction.customId.startsWith('reject_receipt_'))
    ) {
        
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (!member.roles.cache.has(ALLOWED_ROLE_ID)) {
            return interaction.reply({ content: 'ليس لديك الصلاحية لتنفيذ هذا الإجراء.', ephemeral: true });
        }

        const userId = interaction.customId.split('_')[2]; 

        if (interaction.customId.startsWith('accept_receipt_')) {
            await handleAcceptReceipt(interaction, userId);
        } else if (interaction.customId.startsWith('reject_receipt_')) {
            await handleRejectReceipt(interaction, userId);
        }
    }
});

async function sendWebhookNotification(receiptData) {
    const user = await client.users.fetch(receiptData.userId);

    const webhookData = {
        username: user.username,
        avatar_url: user.displayAvatarURL({ format: 'png', size: 1024 }),
        content: `**<@${receiptData.userId}> شكرا لك على الشراء **`,
        embeds: [
            {
                title: 'Purchase Completed Successfully.',
                description: `\`\`\`\nNitro × ${receiptData.quantity}\n\`\`\``,
                color: 86440,
                image: {
                    url: config.imageUrl 
                },
                thumbnail: {
                    url: config.thumbnailUrl 
                }
            }
        ]
    };

    try {
        await axios.post(WEBHOOK_URL, webhookData);
    } catch (error) {
        console.error('Error sending webhook notification:', error);
    }
}
async function handleAcceptReceipt(interaction) {
    const userId = interaction.customId.split('_')[2];
    const receiptDataPath = path.join(__dirname, 'receipts', `${userId}.json`);

    let receiptData;
    try {
        receiptData = JSON.parse(fs.readFileSync(receiptDataPath, 'utf-8'));
    } catch (err) {
        console.error('Error reading receipt data file:', err);
        await interaction.reply({ content: '** تعذر الحصول على البيانات المطلوبة **', ephemeral: true });
        return;
    }

    const nitroPath = path.join(__dirname, 'stock', 'nitro.txt');
    let products;
    try {
        products = fs.readFileSync(nitroPath, 'utf-8').split('\n').filter(line => line.trim() !== '');
    } catch (err) {
        console.error('Error reading nitro stock file:', err);
        await interaction.reply({ content: '** تعذر الحصول على البيانات المطلوبة **', ephemeral: true });
        return;
    }

    if (products.length >= receiptData.quantity) {
        const productsToSend = products.slice(0, receiptData.quantity);
        const updatedProducts = products.slice(receiptData.quantity);
        fs.writeFileSync(nitroPath, updatedProducts.join('\n'), 'utf-8');

        const embed = new MessageEmbed()
            .setDescription(`**شكرا لك على الشراء\n${productsToSend.join('\n')}**`)
            .setColor(86440);

        const button = new MessageButton()
            .setStyle('LINK')
            .setLabel('قيمنا')
            .setURL('https://discord.com/channels/1231215530061594756/1231215531021959319'); 

        const row = new MessageActionRow().addComponents(button);

        let user;
        try {
            user = await client.users.fetch(receiptData.userId);
        } catch (err) {
            console.error('Error fetching user data:', err);
            await interaction.reply({ content: '** تعذر الحصول على بيانات المستخدم **', ephemeral: true });
            return;
        }

        try {
            await user.send({ embeds: [embed], components: [row] });
        } catch (err) {
            console.error('Error sending message to user:', err);
            await interaction.reply({ content: '** تعذر إرسال الرسالة للمستخدم **', ephemeral: true });
            return;
        }

        await interaction.reply({ content: '**تم التأكد من الايصال وسوف يتم ارسال المنتج .**', ephemeral: true });

        fs.unlinkSync(receiptDataPath);

        try {
            await sendWebhookNotification(receiptData);
        } catch (err) {
            console.error('Error sending webhook notification:', err);
        }
    } else {
        await interaction.reply({ content: '** المعذرة . لا يوجد كمية كافية .**', ephemeral: true });
    }
}


async function handleRejectReceipt(interaction, userId) {
    const receiptDataPath = path.join(__dirname, 'receipts', `${userId}.json`);

    let receiptData;
    try {
        receiptData = JSON.parse(fs.readFileSync(receiptDataPath, 'utf-8'));
    } catch (err) {
        console.error('Error reading receipt data file:', err);
        await interaction.reply({ content: '** تعذر الحصول على البيانات المطلوبة **', ephemeral: true });
        return;
    }

    const embed = new MessageEmbed()
        .setTitle('تم رفض الطلب بنجاح')
        .setColor('RED');

    const user = await client.users.fetch(receiptData.userId);
    await user.send({ embeds: [embed] });


    
    await interaction.reply({ content: 'تم رفض الإيصال.', ephemeral: true });

    fs.unlinkSync(receiptDataPath);
}

