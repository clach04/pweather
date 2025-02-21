const { calculateHeatIndex, calculateWindChill, getWeatherIcon, getCardinalDirection, getUVDescription, celsiusToFahrenheit } = require('../utils')
const axios = require('axios');

const { find } = require('geo-tz')
const moment = require('moment-timezone');

const debug = true; // if true, will add development-specific strings
var weatherProvider = (debug) ? "met.no DEV" : "met.no"

var json;

function setJson(JSON) {
    json = JSON;
}

module.exports = {
    getJSON: async function (latitude, longitude, units, language) {
        return await getJson(latitude, longitude, units, language);
    },
}

async function getJson(latitude, longitude, units, language) {
    // Map our units to the conversions needed later
    // met.no supplies temperature in Celsius, wind speed in m/s, pressure in hPa
    await axios.get(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${latitude}&lon=${longitude}`, {
        headers: {
            "User-Agent": "pWeather/1.0.0 gitlab.com/jplexer/pweather"
        }
    })
    .then((response) => {
        const forecastData = response.data;
        const timeseries = forecastData.properties.timeseries;
        // Generate current conditions and forecast based on met.no timeseries
        const conditions = generateConditions(latitude, longitude, units, language, timeseries);
        const forecast = generateForecast(latitude, longitude, units, language, timeseries);
    
        setJson({
            "conditions": {
                "data": conditions,
                "errors": false
            },
            "fcstdaily7": {
                "data": forecast,
                "errors": false
            },
            "metadata": {
                "transaction_id": Math.floor(Date.now() / 1000).toString(),
                "version": 2
            }
        });
    })
    .catch((error) => {
        console.log("got an error");
        throw error;
    });

    console.log(json);
    return json;
}

function generateConditions(latitude, longitude, units, language, timeseries) {
    // Use the first timeseries element for current conditions.
    let currentTimeEntry = timeseries[0];
    let details = currentTimeEntry.data.instant.details;
    let summary = "";
    let symbol = 0;
    if (currentTimeEntry.data.next_1_hours && currentTimeEntry.data.next_1_hours.summary) {
        summary = currentTimeEntry.data.next_1_hours.summary.symbol_code;
        symbol = getWeatherIcon(summary);
    }
    // Adjust temperature if needed
    let temp = Math.round(details.air_temperature);
    if(units === 'e' || units === 'h'){
        temp = Math.round(celsiusToFahrenheit(temp));
    }
    // Use current timestamp from the API time field (in ISO format)
    let obsTime = moment(currentTimeEntry.time).unix();
    let localdate = new Date();

    let weathercaseContent = {
        "altimeter": details.air_pressure_at_sea_level,
        "dewpt": Math.round(details.air_temperature), // simplified – dew point not provided directly
        "feels_like": temp, // met.no does not provide an apparent temperature directly
        "gust": details.wind_gust ? Math.round(details.wind_gust) : Math.round(details.wind_speed),
        "hi": Math.round(calculateHeatIndex(temp, details.relative_humidity)),
        "precip_1hour": (currentTimeEntry.data.next_1_hours && currentTimeEntry.data.next_1_hours.details && currentTimeEntry.data.next_1_hours.details.precipitation_amount) || 0,
        "precip_24hour": 0, // not directly provided
        "precip_6hour": 0,  // not directly provided
        "rh": details.relative_humidity,
        "temp": temp,
        "temp_max_24hour": temp,
        "temp_min_24hour": temp,
        "vis": details.visibility || 0,
        "wc": Math.round(calculateWindChill(temp, details.wind_speed)),
        "wspd": Math.round(details.wind_speed)
    }

    // Day indicator: Check if current time is between sunrise and sunset.
    // As met.no does not directly supply sunrise/sunset in the instant data,
    // here we use simplistic defaults. Adjust as needed.
    let dayInd = "D";
    
    return {
        "metadata": {
            "expire_time_gmt": obsTime + 600,
            "language": language,
            "latitude": +latitude,
            "longitude": +longitude,
            "status_code": 200,
            "transaction_id": "lol!",
            "units": units,
            "version": "1"
        },
        "observation": {
            "class": "observation",
            "clds": summary,
            "day_ind": dayInd,
            "dow": daysOfWeek(localdate.getDay()),
            "expire_time_gmt": obsTime + 600,
            "icon_code": symbol,
            "icon_extd": symbol * 100,
            [unitsToWeatherCase(units)]: weathercaseContent,
            "obs_time": obsTime,
            "phrase_12char": summary,
            "phrase_22char": summary,
            "phrase_32char": summary,
            "uv_desc": getUVDescription(0),
            "uv_index": 0,
            "wdir": details.wind_from_direction,
            "wdir_cardinal": getCardinalDirection(details.wind_from_direction)
        }
    };
}

function generateForecast(latitude, longitude, units, language, timeseries) {
    // Group timeseries by local date
    let forecastDays = {};
    const timeZone = find(latitude, longitude)[0];
    timeseries.forEach(entry => {
        let localTime = moment(entry.time).tz(timeZone);
        let dateKey = localTime.format('YYYY-MM-DD');
        if (!forecastDays[dateKey]) forecastDays[dateKey] = [];
        forecastDays[dateKey].push(entry);
    });
    
    // For each day, choose the forecast closest to 12:00 for day and closest to 00:00 for night.
    let forecasts = [];
    Object.keys(forecastDays).forEach(date => {
        const dayEntries = forecastDays[date];
        let dayEntry = findClosestHour(dayEntries, 12);
        let nightEntry = findClosestHour(dayEntries, 0);
        if (dayEntry && nightEntry) {
            // Extract details for day and night parts.
            let dayDetails = dayEntry.data.instant.details;
            let nightDetails = nightEntry.data.instant.details;
            
            let dayTemp = Math.round(dayDetails.air_temperature);
            let nightTemp = Math.round(nightDetails.air_temperature);
            if(units === 'e' || units === 'h'){
                dayTemp = Math.round(celsiusToFahrenheit(dayTemp));
                nightTemp = Math.round(celsiusToFahrenheit(nightTemp));
            }
            let daySymbol = 0, nightSymbol = 0;
            if(dayEntry.data.next_1_hours && dayEntry.data.next_1_hours.summary) {
                daySymbol = getWeatherIcon(dayEntry.data.next_1_hours.summary.symbol_code, true);
            }
            if(nightEntry.data.next_1_hours && nightEntry.data.next_1_hours.summary) {
                nightSymbol = getWeatherIcon(nightEntry.data.next_1_hours.summary.symbol_code, false);
            }

            // Local formatted times
            let local_sunrise = moment(date + "T06:00:00").tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');
            let local_sunset = moment(date + "T18:00:00").tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');
            let valid_local = moment(date + "T12:00:00").tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');

            var daypart = {
                "alt_daypart_name": moment(date).format('dddd'),
                "clds": dayEntry.data.next_1_hours ? dayEntry.data.next_1_hours.summary.symbol_code : "",
                "day_ind": "D",
                "daypart_name": moment(date).format('dddd'),
                "fcst_valid": moment(dayEntry.time).unix() * 1000,
                "fcst_valid_local": local_sunrise,
                "golf_category": "boring sports",
                "hi": Math.round(calculateHeatIndex(dayTemp, dayDetails.relative_humidity)),
                "icon_code": daySymbol,
                "icon_extd": daySymbol * 100,
                "long_daypart_name": moment(date).format('dddd'),
                "narrative": `Daytime: High of ${dayTemp}${units === 'm' ? 'C' : 'F'}. Winds ${getCardinalDirection(dayDetails.wind_from_direction)} at ${dayDetails.wind_speed}. Powered by ${weatherProvider}`,
                "phrase_12char": dayEntry.data.next_1_hours ? dayEntry.data.next_1_hours.summary.symbol_code : "",
                "phrase_22char": dayEntry.data.next_1_hours ? dayEntry.data.next_1_hours.summary.symbol_code : "",
                "phrase_32char": dayEntry.data.next_1_hours ? dayEntry.data.next_1_hours.summary.symbol_code : "",
                "pop": dayEntry.data.next_1_hours && dayEntry.data.next_1_hours.details ? dayEntry.data.next_1_hours.details.precipitation_amount * 100 : 0,
                "precip_type": "rain",
                "qpf": dayEntry.data.next_1_hours && dayEntry.data.next_1_hours.details ? Math.round(dayEntry.data.next_1_hours.details.precipitation_amount * 100) / 100 : 0,
                "qualifier": "Cool.",
                "qualifier_code": "Q5053",
                "rh": dayDetails.relative_humidity,
                "shortcast": dayEntry.data.next_1_hours ? dayEntry.data.next_1_hours.summary.symbol_code : "",
                "snow_qpf": 0,
                "snow_range": "",
                "temp": dayTemp,
                "temp_phrase": "High " + dayTemp + (units === 'm' ? "C" : "F"),
                "thunder_enum": 0,
                "thunder_enum_phrase": "No thunder",
                "uv_desc": getUVDescription(0),
                "uv_index": 0,
                "uv_index_raw": 0,
                "wc": Math.round(calculateWindChill(dayTemp, dayDetails.wind_speed)),
                "wdir": dayDetails.wind_from_direction,
                "wdir_cardinal": getCardinalDirection(dayDetails.wind_from_direction),
                "wind_phrase": "Winds " + getCardinalDirection(dayDetails.wind_from_direction) + " at " + dayDetails.wind_speed,
                "wspd": Math.round(dayDetails.wind_speed)
            };

            var nightpart = {
                "alt_daypart_name": moment(date).format('dddd') + " Night",
                "clds": nightEntry.data.next_1_hours ? nightEntry.data.next_1_hours.summary.symbol_code : "",
                "day_ind": "N",
                "daypart_name": moment(date).format('dddd') + " Night",
                "fcst_valid": moment(nightEntry.time).unix() * 1000,
                "fcst_valid_local": local_sunset,
                "golf_category": "boring sports",
                "hi": Math.round(calculateHeatIndex(nightTemp, nightDetails.relative_humidity)),
                "icon_code": nightSymbol,
                "icon_extd": nightSymbol * 100,
                "long_daypart_name": moment(date).format('dddd') + " Night",
                "narrative": `Nighttime: Low of ${nightTemp}${units === 'm' ? 'C' : 'F'}. Winds ${getCardinalDirection(nightDetails.wind_from_direction)} at ${nightDetails.wind_speed}. Powered by ${weatherProvider}`,
                "phrase_12char": nightEntry.data.next_1_hours ? nightEntry.data.next_1_hours.summary.symbol_code : "",
                "phrase_22char": nightEntry.data.next_1_hours ? nightEntry.data.next_1_hours.summary.symbol_code : "",
                "phrase_32char": nightEntry.data.next_1_hours ? nightEntry.data.next_1_hours.summary.symbol_code : "",
                "pop": nightEntry.data.next_1_hours && nightEntry.data.next_1_hours.details ? nightEntry.data.next_1_hours.details.precipitation_amount * 100 : 0,
                "precip_type": "rain",
                "qpf": nightEntry.data.next_1_hours && nightEntry.data.next_1_hours.details ? Math.round(nightEntry.data.next_1_hours.details.precipitation_amount * 100) / 100 : 0,
                "qualifier": "Cool.",
                "qualifier_code": "Q5053",
                "rh": nightDetails.relative_humidity,
                "shortcast": nightEntry.data.next_1_hours ? nightEntry.data.next_1_hours.summary.symbol_code : "",
                "snow_qpf": 0,
                "snow_range": "",
                "temp": nightTemp,
                "temp_phrase": "Low " + nightTemp + (units === 'm' ? "C" : "F"),
                "thunder_enum": 0,
                "thunder_enum_phrase": "No thunder",
                "uv_desc": "Low",
                "uv_index": 0,
                "uv_index_raw": 0,
                "wc": Math.round(calculateWindChill(nightTemp, nightDetails.wind_speed)),
                "wdir": nightDetails.wind_from_direction,
                "wdir_cardinal": getCardinalDirection(nightDetails.wind_from_direction),
                "wind_phrase": "Winds " + getCardinalDirection(nightDetails.wind_from_direction) + " at " + nightDetails.wind_speed,
                "wspd": Math.round(nightDetails.wind_speed)
            };

            forecasts.push({
                'class': 'fod_long_range_daily',
                'day': daypart,
                'dow': moment(date).format('dddd'),
                // Using the day forecast time plus 24 hours for expiration:
                'expire_time_gmt': moment(date + "T12:00:00").unix() + 86400,
                'fcst_valid': moment(dayEntry.time).unix() + 25200,
                'fcst_valid_local': valid_local,
                'max_temp': dayTemp,
                'min_temp': nightTemp,
                'night': nightpart,
                'qpf': dayEntry.data.next_1_hours && dayEntry.data.next_1_hours.details ? dayEntry.data.next_1_hours.details.precipitation_amount * 100 : 0,
                'snow_qpf': 0,
                'sunrise': local_sunrise,
                'sunset': local_sunset,
            });
        }
    });
    
    return { forecasts: forecasts };
}

function findClosestHour(entries, targetHour) {
    let selected = null;
    let minDiff = Number.MAX_VALUE;
    entries.forEach(entry => {
        let hr = moment(entry.time).hour();
        let diff = Math.abs(hr - targetHour);
        if(diff < minDiff) {
            minDiff = diff;
            selected = entry;
        }
    });
    return selected;
}

function daysOfWeek(dayIndex) {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[dayIndex];
}

function unitsToWeatherCase(units) {
    switch(units) {
        case 'm':
            return "metric";
        case 'h':
            return "uk_hybrid";
        case 'e':
            return "imperial";
        default:
            return "metric";
    }
}