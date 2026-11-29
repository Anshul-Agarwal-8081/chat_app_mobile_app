async function isBlockedPair(UserModel, firstId, secondId) {
  const [first, second] = await Promise.all([
    UserModel.findById(firstId).select('blockedUsers'),
    UserModel.findById(secondId).select('blockedUsers'),
  ]);
  return Boolean(
    first?.blockedUsers?.some((id) => String(id) === String(secondId))
    || second?.blockedUsers?.some((id) => String(id) === String(firstId)),
  );
}

module.exports = { isBlockedPair };
