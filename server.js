const express = require("express");
const fs = require("fs").promises;
const yaml = require("yaml");
const xml2js = require("xml2js");
const cors = require("cors");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.text({ type: ["application/xml", "application/yaml"] }));

// Supported formats
const FORMATS = {
  json: { extension: "json", contentType: "application/json" },
  yaml: { extension: "yaml", contentType: "application/yaml" },
  xml: { extension: "xml", contentType: "application/xml" },
};

// File reading functions
async function readJSON(filePath) {
  const data = await fs.readFile(filePath, "utf8");
  return JSON.parse(data);
}

async function readYAML(filePath) {
  const data = await fs.readFile(filePath, "utf8");
  return yaml.parse(data);
}

async function readXML(filePath) {
  const data = await fs.readFile(filePath, "utf8");
  return new Promise((resolve, reject) => {
    xml2js.parseString(data, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

// File writing functions
async function writeJSON(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}

async function writeYAML(filePath, data) {
  await fs.writeFile(filePath, yaml.stringify(data));
}

async function writeXML(filePath, data) {
  const builder = new xml2js.Builder();
  const xml = builder.buildObject(data);
  await fs.writeFile(filePath, xml);
}

// Convert XML structure to/from our standard format
function xmlToStandard(xmlData) {
  const database = xmlData.database;
  const result = {};

  for (const key in database) {
    if (Array.isArray(database[key])) {
      result[key] = database[key].map((item) => {
        const obj = {};
        for (const prop in item) {
          obj[prop] = Array.isArray(item[prop]) ? item[prop][0] : item[prop];
        }
        return obj;
      });
    }
  }
  return result;
}

function standardToXml(standardData) {
  const result = { database: {} };

  for (const key in standardData) {
    result.database[key] = standardData[key].map((item) => {
      const obj = {};
      for (const prop in item) {
        obj[prop] = [item[prop]];
      }
      return obj;
    });
  }
  return result;
}

// Route to get entire database
app.get("/db/:format", async (req, res) => {
  try {
    const format = req.params.format;
    if (!FORMATS[format]) {
      return res
        .status(400)
        .json({ error: "Unsupported format. Use json, yaml, or xml" });
    }

    const filePath = `db.${FORMATS[format].extension}`;
    let data;

    switch (format) {
      case "json":
        data = await readJSON(filePath);
        break;
      case "yaml":
        data = await readYAML(filePath);
        break;
      case "xml":
        const xmlData = await readXML(filePath);
        data = xmlToStandard(xmlData);
        break;
    }

    res.set("Content-Type", FORMATS[format].contentType);

    switch (format) {
      case "json":
        res.json(data);
        break;
      case "yaml":
        res.send(yaml.stringify(data));
        break;
      case "xml":
        const xmlOutput = standardToXml(data);
        const builder = new xml2js.Builder();
        res.send(builder.buildObject(xmlOutput));
        break;
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Route to get specific collection
app.get("/db/:format/:collection", async (req, res) => {
  try {
    const { format, collection } = req.params;
    if (!FORMATS[format]) {
      return res.status(400).json({ error: "Unsupported format" });
    }

    const filePath = `db.${FORMATS[format].extension}`;
    let fullData;

    switch (format) {
      case "json":
        fullData = await readJSON(filePath);
        break;
      case "yaml":
        fullData = await readYAML(filePath);
        break;
      case "xml":
        const xmlData = await readXML(filePath);
        fullData = xmlToStandard(xmlData);
        break;
    }

    if (!fullData[collection]) {
      return res.status(404).json({ error: "Collection not found" });
    }

    res.set("Content-Type", FORMATS[format].contentType);

    switch (format) {
      case "json":
        res.json(fullData[collection]);
        break;
      case "yaml":
        res.send(yaml.stringify(fullData[collection]));
        break;
      case "xml":
        const xmlOutput = { [collection]: fullData[collection] };
        const builder = new xml2js.Builder();
        res.send(builder.buildObject(xmlOutput));
        break;
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Route to get specific item from collection
app.get("/db/:format/:collection/:id", async (req, res) => {
  try {
    const { format, collection, id } = req.params;
    if (!FORMATS[format]) {
      return res.status(400).json({ error: "Unsupported format" });
    }

    const filePath = `db.${FORMATS[format].extension}`;
    let fullData;

    switch (format) {
      case "json":
        fullData = await readJSON(filePath);
        break;
      case "yaml":
        fullData = await readYAML(filePath);
        break;
      case "xml":
        const xmlData = await readXML(filePath);
        fullData = xmlToStandard(xmlData);
        break;
    }

    if (!fullData[collection]) {
      return res.status(404).json({ error: "Collection not found" });
    }

    const item = fullData[collection].find((item) => {
      const idField = Object.keys(item).find(
        (key) => key.includes("_id") || key.includes("id")
      );
      return item[idField] == id;
    });

    if (!item) {
      return res.status(404).json({ error: "Item not found" });
    }

    res.set("Content-Type", FORMATS[format].contentType);

    switch (format) {
      case "json":
        res.json(item);
        break;
      case "yaml":
        res.send(yaml.stringify(item));
        break;
      case "xml":
        const xmlOutput = { item };
        const builder = new xml2js.Builder();
        res.send(builder.buildObject(xmlOutput));
        break;
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Route to add new item to collection (POST)
app.post("/db/:format/:collection", async (req, res) => {
  try {
    const { format, collection } = req.params;
    if (!FORMATS[format]) {
      return res.status(400).json({ error: "Unsupported format" });
    }

    const filePath = `db.${FORMATS[format].extension}`;
    let fullData;

    switch (format) {
      case "json":
        fullData = await readJSON(filePath);
        break;
      case "yaml":
        fullData = await readYAML(filePath);
        break;
      case "xml":
        const xmlData = await readXML(filePath);
        fullData = xmlToStandard(xmlData);
        break;
    }

    if (!fullData[collection]) {
      return res.status(404).json({ error: "Collection not found" });
    }

    const newItem = req.body;
    fullData[collection].push(newItem);

    switch (format) {
      case "json":
        await writeJSON(filePath, fullData);
        break;
      case "yaml":
        await writeYAML(filePath, fullData);
        break;
      case "xml":
        const xmlOutput = standardToXml(fullData);
        await writeXML(filePath, xmlOutput);
        break;
    }

    res.status(201).json({ message: "Item added successfully", item: newItem });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Route to update item in collection (PUT)
app.put("/db/:format/:collection/:id", async (req, res) => {
  try {
    const { format, collection, id } = req.params;
    if (!FORMATS[format]) {
      return res.status(400).json({ error: "Unsupported format" });
    }

    const filePath = `db.${FORMATS[format].extension}`;
    let fullData;

    switch (format) {
      case "json":
        fullData = await readJSON(filePath);
        break;
      case "yaml":
        fullData = await readYAML(filePath);
        break;
      case "xml":
        const xmlData = await readXML(filePath);
        fullData = xmlToStandard(xmlData);
        break;
    }

    if (!fullData[collection]) {
      return res.status(404).json({ error: "Collection not found" });
    }

    const itemIndex = fullData[collection].findIndex((item) => {
      const idField = Object.keys(item).find(
        (key) => key.includes("_id") || key.includes("id")
      );
      return item[idField] == id;
    });

    if (itemIndex === -1) {
      return res.status(404).json({ error: "Item not found" });
    }

    fullData[collection][itemIndex] = {
      ...fullData[collection][itemIndex],
      ...req.body,
    };

    switch (format) {
      case "json":
        await writeJSON(filePath, fullData);
        break;
      case "yaml":
        await writeYAML(filePath, fullData);
        break;
      case "xml":
        const xmlOutput = standardToXml(fullData);
        await writeXML(filePath, xmlOutput);
        break;
    }

    res.json({
      message: "Item updated successfully",
      item: fullData[collection][itemIndex],
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Route to delete item from collection (DELETE)
app.delete("/db/:format/:collection/:id", async (req, res) => {
  try {
    const { format, collection, id } = req.params;
    if (!FORMATS[format]) {
      return res.status(400).json({ error: "Unsupported format" });
    }

    const filePath = `db.${FORMATS[format].extension}`;
    let fullData;

    switch (format) {
      case "json":
        fullData = await readJSON(filePath);
        break;
      case "yaml":
        fullData = await readYAML(filePath);
        break;
      case "xml":
        const xmlData = await readXML(filePath);
        fullData = xmlToStandard(xmlData);
        break;
    }

    if (!fullData[collection]) {
      return res.status(404).json({ error: "Collection not found" });
    }

    const itemIndex = fullData[collection].findIndex((item) => {
      const idField = Object.keys(item).find(
        (key) => key.includes("_id") || key.includes("id")
      );
      return item[idField] == id;
    });

    if (itemIndex === -1) {
      return res.status(404).json({ error: "Item not found" });
    }

    const deletedItem = fullData[collection].splice(itemIndex, 1)[0];

    switch (format) {
      case "json":
        await writeJSON(filePath, fullData);
        break;
      case "yaml":
        await writeYAML(filePath, fullData);
        break;
      case "xml":
        const xmlOutput = standardToXml(fullData);
        await writeXML(filePath, xmlOutput);
        break;
    }

    res.json({ message: "Item deleted successfully", item: deletedItem });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
