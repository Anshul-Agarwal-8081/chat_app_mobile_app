export function authErrorMessage(error) {
  const responseMessage = error.response?.data?.error || error.response?.data?.message;
  if (typeof responseMessage === 'string' && responseMessage.trim()) return responseMessage;
  if (error.code === 'ECONNABORTED') {
    return 'ConnectX took too long to respond. Check that the backend and database are running, then try again.';
  }
  if (error.code === 'ERR_NETWORK') {
    return `Could not connect to ${error.config?.baseURL || 'the ConnectX API'}. On Expo Go, make sure your phone and computer share Wi-Fi and the API uses your computer’s LAN address.`;
  }
  return error.message || 'Something went wrong. Please try again.';
}
