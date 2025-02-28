require('dotenv').config();
const express = require('express');
const pirateWeather = require('./providers/pirateWeather');
const metno = require('./providers/metno');
const openmeteo = require('./providers/openmeteo');

const app = express();
const port = process.env.PORT || 9036;

const source = process.env.SOURCE || "metno";

const debug = false;

app.get('/heartbeat', (req, res) => {
    res.send({valid: true});
});

app.get('/api/v1/geocode/:latitude/:longitude', async (req, res) => {
    const latitude = req.params.latitude;
    const longitude = req.params.longitude;
    const units = req.query.units || 'm';
    const language = req.query.language || 'en_US';

    if (debug) {
        console.log(`Received Request to /api/v1/geocode/${latitude}/${longitude}`)
    }

    if (source.toLowerCase() == "pirateweather") {
        try {
            var json = await pirateWeather.getJSON(latitude, longitude, units, language)
            res.json(json);
        } catch (error) {
            res.send('Error');
        }
        
    } else if (source.toLowerCase() == "metno") {
        try {
            var json = await metno.getJSON(latitude, longitude, units, language)
            res.json(json);
        } catch (error) {
            res.send('Error');
        }
        
    } else if (source.toLowerCase() == "openmeteo") {
        try {
            var json = await openmeteo.getJSON(latitude, longitude, units, language)
            res.json(json);
        } catch (error) {
            res.send('Error');
        }
        
    } else {
        //if it is none of the above
        res.send('Error');
    }
});

app.listen(port, () => {
    console.log(`Server listening at http://localhost:${port}`);
});