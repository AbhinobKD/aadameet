import { TOPIC_ROOT } from './config.js';

/** Single place that knows the broker's topic layout:  smartplug/<hashedEmail>/<hashedPassword>/… */
export function topicsFor(user) {
  const base = `${TOPIC_ROOT}/${user.hashed_email}/${user.hashed_password}`;
  return {
    base,
    fetch: `${base}/fetch`,
    removeDevices: `${base}/rmvdevice`,
    control: (id) => `${base}/${id}/control`,
    status: (id) => `${base}/${id}/status`,
    online: (id) => `${base}/${id}/OF`,
  };
}
