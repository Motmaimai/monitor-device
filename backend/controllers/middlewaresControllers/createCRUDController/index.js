const mongoose = require('mongoose');
const { listCatalog } = require('../../../utils/catalogQuery');

const create = require('./create');
const read = require('./read');
const update = require('./update');
const remove = require('./remove');
const search = require('./search');
const filter = require('./filter');
const listAll = require('./listAll');
const removeList = require('./removeList');
const paginatedList = require('./paginatedList');

const createCRUDController = (modelName) => {
  const Model = mongoose.model(modelName);
  let crudMethods = {};

  // Each method returns the handler's promise so catchErrors() receives a rejection. Without the
  // return, a throw (e.g. new ObjectId('bad') from a query param) was an unhandled rejection
  // that terminated the whole Node process.

  crudMethods.create = async (req, res) => {
    return create(Model, req, res);
  };
  crudMethods.read = async (req, res) => {
    return read(Model, req, res);
  };
  crudMethods.update = async (req, res) => {
    return update(Model, req, res);
  };
  crudMethods.delete = async (req, res) => {
    return remove(Model, req, res);
  };
  crudMethods.deleteList = async (req, res) => {
    return removeList(Model, req, res);
  };
  crudMethods.list = async (req, res) => {
    return ['Part', 'Factory', 'ToolVersion', 'SoftwareCheck'].includes(modelName) ? listCatalog(Model, req, res) : paginatedList(Model, req, res);
  };
  crudMethods.listAll = async (req, res) => {
    return listAll(Model, req, res);
  };
  crudMethods.search = async (req, res) => {
    return search(Model, req, res);
  };

  crudMethods.filter = async (req, res) => {
    return filter(Model, req, res);
  };


  return crudMethods;
};

module.exports = createCRUDController;
