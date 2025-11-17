const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const { ObjectId } = require('mongodb');

const cron = require('node-cron');
const axios = require('axios');

exports.taskTrackingDevice = cron.schedule(
  '0 * * * *',
  () => {
    console.log('Start Job');
    trackingDevice();
    console.log('End Start Job');
  },
  {
    scheduled: false,
  }
);

const trackingDevice = async () => {
  const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });
  const identifyList = listCheck.map((i) => i.identify);

  const devices = await Device.find({ removed: false }).populate();
  devices.forEach((device) => {
    const network = device.networkInterfaces.find((x) => {
      return x.default;
    });

    axios
      .get(`http://${network.ip4}:1234/tracking`)
      .then(async (response) => {
        let updateData = response.data.result;
        updateData.isOnline = true;
        const program = updateData.program;

        const violatedSoftwares = program.filter(
          (p) => identifyList.includes(p.appName) || identifyList.includes(p.DisplayName)
        );

        if (violatedSoftwares.length > 0) {
          program.softwareInfringement = true;
        }

        const update = await Device.findOneAndUpdate(
          { _id: new ObjectId(device._id) },
          { $set: updateData },
          { new: true, upsert: true }
        );

        const history = await new DeviceHistory({
          ...updateData,
          device: device._id,
        }).save();
      })
      .catch((error) => {});
  });
};
