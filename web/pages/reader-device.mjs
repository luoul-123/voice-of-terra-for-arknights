/** @param {Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints"> & {userAgentData?: {mobile?: boolean}}} navigator */
export function usesMobileReader({userAgent, platform, maxTouchPoints, userAgentData}) {
  // iPadOS can request a desktop user agent, even when used with a trackpad.
  return userAgentData?.mobile === true || /Android|iPhone|iPad|iPod|Windows Phone/i.test(userAgent)
    || (platform === "MacIntel" && maxTouchPoints > 1);
}
