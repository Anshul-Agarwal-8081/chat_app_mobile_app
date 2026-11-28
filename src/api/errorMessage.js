export function authErrorMessage(error) {
  if (error.response?.data?.error) return error.response.data.error;
  if (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK') {
    return 'Could not reach ConnectX. Check the API address and your network.';
  }
  return error.message || 'Something went wrong. Please try again.';
}
