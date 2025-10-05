const nodemailer = require('nodemailer');

// Create transporter
const createTransporter = () => {
  return nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
};

// Send email
const sendEmail = async (options) => {
  try {
    const transporter = createTransporter();
    
    const mailOptions = {
      from: `"HelpDesk Mini" <${process.env.EMAIL_USER}>`,
      to: options.email,
      subject: options.subject,
      html: options.message
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent:', info.messageId);
    return info;
  } catch (error) {
    console.error('Email sending error:', error);
    throw error;
  }
};

// Send welcome email
const sendWelcomeEmail = async (user) => {
  const message = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #333;">Welcome to HelpDesk Mini!</h2>
      <p>Hello ${user.name},</p>
      <p>Thank you for registering with HelpDesk Mini. We're excited to have you on board!</p>
      <p>You can now:</p>
      <ul>
        <li>Create support tickets</li>
        <li>Track your ticket status</li>
        <li>Communicate with our support team</li>
      </ul>
      <p>If you have any questions, feel free to reach out to us.</p>
      <p>Best regards,<br>The HelpDesk Mini Team</p>
    </div>
  `;

  return sendEmail({
    email: user.email,
    subject: 'Welcome to HelpDesk Mini!',
    message
  });
};

// Send ticket created email
const sendTicketCreatedEmail = async (user, ticket) => {
  const message = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #333;">Ticket Created Successfully</h2>
      <p>Hello ${user.name},</p>
      <p>Your support ticket has been created successfully.</p>
      <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <h3>Ticket Details:</h3>
        <p><strong>Ticket ID:</strong> ${ticket.ticketId}</p>
        <p><strong>Title:</strong> ${ticket.title}</p>
        <p><strong>Priority:</strong> ${ticket.priority}</p>
        <p><strong>Status:</strong> ${ticket.status}</p>
      </div>
      <p>You can track your ticket status by logging into your account.</p>
      <p>Best regards,<br>The HelpDesk Mini Team</p>
    </div>
  `;

  return sendEmail({
    email: user.email,
    subject: `Ticket Created: ${ticket.ticketId}`,
    message
  });
};

// Send ticket status update email
const sendTicketStatusUpdateEmail = async (user, ticket, oldStatus, newStatus) => {
  const message = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #333;">Ticket Status Updated</h2>
      <p>Hello ${user.name},</p>
      <p>Your support ticket status has been updated.</p>
      <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <h3>Ticket Details:</h3>
        <p><strong>Ticket ID:</strong> ${ticket.ticketId}</p>
        <p><strong>Title:</strong> ${ticket.title}</p>
        <p><strong>Status:</strong> <span style="color: #007bff;">${oldStatus}</span> → <span style="color: #28a745;">${newStatus}</span></p>
      </div>
      <p>You can view the full details by logging into your account.</p>
      <p>Best regards,<br>The HelpDesk Mini Team</p>
    </div>
  `;

  return sendEmail({
    email: user.email,
    subject: `Ticket Status Updated: ${ticket.ticketId}`,
    message
  });
};

// Send SLA breach notification
const sendSLABreachNotification = async (user, ticket) => {
  const message = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #dc3545;">⚠️ SLA Breach Alert</h2>
      <p>Hello ${user.name},</p>
      <p>A ticket has breached its SLA deadline and requires immediate attention.</p>
      <div style="background-color: #f8d7da; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #dc3545;">
        <h3>Ticket Details:</h3>
        <p><strong>Ticket ID:</strong> ${ticket.ticketId}</p>
        <p><strong>Title:</strong> ${ticket.title}</p>
        <p><strong>Priority:</strong> ${ticket.priority}</p>
        <p><strong>Status:</strong> ${ticket.status}</p>
        <p><strong>SLA Due Date:</strong> ${new Date(ticket.sla.dueDate).toLocaleString()}</p>
      </div>
      <p>Please take immediate action to resolve this ticket.</p>
      <p>Best regards,<br>The HelpDesk Mini Team</p>
    </div>
  `;

  return sendEmail({
    email: user.email,
    subject: `🚨 SLA Breach: ${ticket.ticketId}`,
    message
  });
};

// Send new comment notification
const sendNewCommentNotification = async (user, ticket, comment) => {
  const message = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #333;">New Comment on Ticket</h2>
      <p>Hello ${user.name},</p>
      <p>A new comment has been added to your support ticket.</p>
      <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <h3>Ticket Details:</h3>
        <p><strong>Ticket ID:</strong> ${ticket.ticketId}</p>
        <p><strong>Title:</strong> ${ticket.title}</p>
        <p><strong>Comment:</strong></p>
        <div style="background-color: white; padding: 10px; border-radius: 3px; border-left: 3px solid #007bff;">
          ${comment.content}
        </div>
      </div>
      <p>You can view the full conversation by logging into your account.</p>
      <p>Best regards,<br>The HelpDesk Mini Team</p>
    </div>
  `;

  return sendEmail({
    email: user.email,
    subject: `New Comment: ${ticket.ticketId}`,
    message
  });
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendTicketCreatedEmail,
  sendTicketStatusUpdateEmail,
  sendSLABreachNotification,
  sendNewCommentNotification
};
