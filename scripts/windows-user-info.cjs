if (process.platform === "win32") {
  const os = require("node:os");
  const userInfo = os.userInfo;

  os.userInfo = (...args) => {
    try {
      return userInfo(...args);
    } catch (error) {
      if (error?.info?.syscall !== "uv_os_get_passwd") throw error;
      return {
        uid: -1,
        gid: -1,
        username: process.env.USERNAME || "windows-user",
        homedir: process.env.USERPROFILE || os.homedir(),
        shell: null,
      };
    }
  };
}
