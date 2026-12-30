const { withMainApplication } = require('expo/config-plugins');

/**
 * Android creates the Application in every process, the isolated one included. Without this, React
 * Native would start there too, for nothing. Isolated processes have user numbers from 99000 to 99999.
 */
module.exports = (config) =>
  withMainApplication(config, (result) => {
    const guard = 'if (android.os.Process.myUid() % 100000 >= 99000) return\n    ';
    let text = result.modResults.contents;
    for (const call of ['DefaultNewArchitectureEntryPoint.releaseLevel = try', 'ApplicationLifecycleDispatcher.onConfigurationChanged(']) {
      if (text.split(call).length !== 2) throw new Error(`MainApplication has changed: ${call}`);
      text = text.replace(call, guard + call);
    }
    result.modResults.contents = text;
    return result;
  });
