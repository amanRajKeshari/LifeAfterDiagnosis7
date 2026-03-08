const axios = require('axios');
const nodemailer = require('nodemailer');

/**
 * Service to orchestrate external notifications via Webhooks and Emails
 */
class NotificationService {
    
    static WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'http://localhost:5001/api/mock/webhook';

    /**
     * Dispatch an emergency match alert to the top qualified Donors.
     * @param {Object} requestData The original patient request details
     * @param {Array} topDonors The AI-sorted list of top donors
     */
    static async dispatchDonorMatches(requestData, topDonors) {
        if (!topDonors || topDonors.length === 0) {
            console.log("\n[NotificationService] No eligible donors found to notify.");
            return;
        }

        console.log(`\n🚨 [NotificationService] Emergency Broadcast Triggered 🚨`);
        console.log(`-> Routing Request to Top ${topDonors.length} Verified Donors via Email Automation`);

        try {
            // Generate a test SMTP service account from ethereal.email
            // In a real production app, you would use SendGrid or an actual Gmail SMTP here
            let testAccount = await nodemailer.createTestAccount();

            // Create reusable transporter object using the default SMTP transport
            let transporter = nodemailer.createTransport({
                host: "smtp.ethereal.email",
                port: 587,
                secure: false, // true for 465, false for other ports
                auth: {
                    user: testAccount.user, // generated ethereal user
                    pass: testAccount.pass, // generated ethereal password
                },
            });

            // Send an email to each matched donor
            for (const donor of topDonors) {
                const info = await transporter.sendMail({
                    from: '"BloodBridge Emergency Network" <alerts@bloodbridge.com>',
                    to: donor.email, 
                    subject: `🚨 EMERGENCY URGENT: Blood Match for ${requestData.patientName}`,
                    html: `
                        <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">
                            <div style="background-color: #FF2E63; padding: 20px; text-align: center; color: white;">
                                <h1 style="margin: 0; font-size: 24px;">Emergency Blood Request</h1>
                            </div>
                            <div style="padding: 20px;">
                                <p>Hello <strong>${donor.name}</strong>,</p>
                                <p>You have been identified as a <strong>${donor.finalPercent || donor.matchPercent}%</strong> match for an urgent request near you!</p>
                                
                                <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
                                    <h3 style="margin-top: 0; color: #FF2E63;">Patient Information:</h3>
                                    <ul style="list-style: none; padding: 0; margin: 0;">
                                        <li><strong>Patient Name:</strong> ${requestData.patientName}</li>
                                        <li><strong>Blood Type Needed:</strong> ${requestData.bloodGroupRequired || requestData.bloodGroup}</li>
                                        <li><strong>Urgency:</strong> ${requestData.urgency}</li>
                                        <li><strong>Hospital:</strong> ${requestData.hospitalName || requestData.hospital} (${requestData.city})</li>
                                        <li><strong>Contact No:</strong> ${requestData.contactNumber || requestData.contact}</li>
                                    </ul>
                                </div>
                                
                                <p>Please open the BloodBridge app to respond to this request immediately!</p>
                            </div>
                            <div style="background-color: #eeeeee; padding: 15px; text-align: center; font-size: 12px; color: #777;">
                                <p>This is an automated alert from the Life After Diagnosis Network.</p>
                            </div>
                        </div>
                    `,
                });

                console.log(`[NotificationService] ✅ Email sent to ${donor.name} (${donor.email})`);
                console.log(`[NotificationService] 👀 Preview URL: ${nodemailer.getTestMessageUrl(info)}\n`);
            }

        } catch (error) {
            console.error(`[NotificationService] ❌ Failed to send emails:`, error.message);
        }
    }
}

module.exports = NotificationService;
