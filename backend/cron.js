const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const { ObjectId } = require('mongodb');

const cron = require('node-cron');
const axios = require('axios');

exports.taskTrackingDevice = cron.schedule(
  '* * * * *',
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
  const devices = await Device.find({removed: false }).populate(
    'createdBy',
    'name'
  );
  devices.forEach(device => {
    const network = device.networkInterfaces.find((x) => {
      return x.default;
    });

    axios.get(`http://${network.ip4}:1234/tracking`)
    .then(async response => {
      const updateData = response.data.result

      const update = await Device.findOneAndUpdate(
        { _id: new ObjectId(device._id) },
        { $set: updateData },
        { new: true, upsert: true }
      );
      
      const history = await new DeviceHistory({
        ...updateData,
        device: device._id
      }).save();

    })
    .catch(error => {
      
    });
  });
};
