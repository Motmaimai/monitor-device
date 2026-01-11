const { execSync } = require('child_process');
const path = require('path');

const serviceName = 'ITTrackingAgent';
const agentExe = `"${path.join(
  process.env.PROGRAMFILES,
  'ITTeamTrackingTool',
  'ITTeamTrackingTool.exe'
)}"`;

try {
  execSync(
    `sc create ${serviceName} binPath= ${agentExe} start= auto`,
    { stdio: 'inherit' }
  );

  execSync(`sc start ${serviceName}`, { stdio: 'inherit' });
} catch (e) {
  console.error('Create service failed', e);
}
