// Plug your SMS gateway in here (e.g. the Grameenphone / bulk-SMS provider the client gives you).
// Until then, codes are only logged on the server.
export async function sendOtpSms(gpNumber: string, code: string): Promise<void> {
  const msg = `Your Cholo Bangladesh code is ${code}. It expires in 5 minutes. Do not share it.`;
  // TODO: call the SMS gateway API with gpNumber and msg.
  console.log(`[sms] to ${gpNumber}: ${msg}`);
}
