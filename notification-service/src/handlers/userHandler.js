/**
 * Handles user-related events (user.created, user.updated).
 *
 * @param {object} message  - The parsed event envelope { version, timestamp, routingKey, data }
 * @param {string} routingKey - The actual routing key, e.g. 'user.created'
 */
export const handleUserEvent = async (message, routingKey) => {
  const { data } = message;

  switch (routingKey) {
    case 'user.created':
      console.log('═══════════════════════════════════════');
      console.log('📧 WELCOME EMAIL');
      console.log(`   To: ${data.email}`);
      console.log(`   Subject: Welcome to BlogPlatform!`);
      console.log(`   Body: Hi there! Your account (role: ${data.role}) has been created.`);
      console.log('═══════════════════════════════════════');
      break;

    case 'user.updated':
      console.log('═══════════════════════════════════════');
      console.log('📧 PROFILE UPDATE NOTIFICATION');
      console.log(`   UserId: ${data.userId}`);
      console.log(`   Updated: ${data.firstName} ${data.lastName}`);
      console.log('═══════════════════════════════════════');
      break;

    default:
      console.log(`[Notification] Unhandled user event: ${routingKey}`, data);
  }
};
