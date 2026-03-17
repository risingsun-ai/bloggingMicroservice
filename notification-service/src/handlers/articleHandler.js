/**
 * Handles article-related events (article.published).
 *
 * @param {object} message  - The parsed event envelope
 * @param {string} routingKey
 */
export const handleArticleEvent = async (message, routingKey) => {
  const { data } = message;

  if (routingKey === 'article.published') {
    console.log('═══════════════════════════════════════');
    console.log('🔔 FOLLOWER NOTIFICATION');
    console.log(`   Type: Email / SMS / Push`);
    console.log(`   Article: "${data.title}"`);
    console.log(`   Author: ${data.authorId}`);
    console.log(`   Slug: ${data.slug}`);
    console.log(`   Published at: ${data.publishedAt}`);
    console.log(`   Message: A new article has been published! Check it out.`);
    console.log('═══════════════════════════════════════');
  } else {
    console.log(`[Notification] Unhandled article event: ${routingKey}`, data);
  }
};
