import E from './eventmanager.js';
import State from './gamestate.js';
import Graphics from './graphics/graphics.js';
import Content from './gamecontent.js';
import { offerChoice } from '../ui/choices.ts';
import Daily from './daily.js';

// The morning's building plan: when a new building is ready to be raised and
// there is more than one to choose from, the keeper is asked which comes first.
// The answer marks that building, as clicking it would; the keeper can also leave
// the order to their own judgement. The game waits while the keeper chooses. On
// the very first morning nobody asks yet: the keeper has not gathered anything,
// and works towards the first building the village needs. The keeper can also ask to
// choose at any time of the day, from the card that shows what is raised next (see
// src/app/graphics/hud.js).

var MORNING_DELAY = 6000;

function G() {
	return Graphics;
}

function waiting() {
	return State.buildings.filter(function(building) {
		return !building.built && !building.obsolete;
	});
}

// "bricklayer3" is the third level of the bricklayer
function buildingName(className) {
	var match = /^([a-z]+?)(\d*)$/.exec(className);
	var name = G().getText('BUILDING_NAMES')[match[1]] || className;
	return match[2] ? name + G().getText('LEVEL_N', match[2]) : name;
}

// The building that brings a material's tiles onto the board, while it does not stand yet
function comesWith(resource) {
	var type = Content.getResourceType(resource);
	var building = type && type.unlockedBy;
	return building && !State.hasBuilding(Content.getBuildingType(building)) ? building : null;
}

// What a building still needs; a material not on the board yet says what brings it
function costText(building) {
	var names = G().getText('RESOURCE_NAMES');
	var parts = [];
	for(var resource in building.requiredResources) {
		if(building.requiredResources[resource] > 0) {
			var part = names[resource] + ' ×' + building.requiredResources[resource];
			var source = comesWith(resource);
			if(source) {
				part += G().getText('NEEDS_BUILDING', buildingName(source));
			}
			parts.push(part);
		}
	}
	return parts.length > 0 ? parts.join(G().getText('LIST_JOIN')) : G().getText('NO_COST');
}

function ask() {
	// Nothing comes up over the result of today's challenge
	if(State.dayNumber <= 1 || Daily.over()) {
		return;
	}
	var buildings = waiting();
	State.plannedSeen = State.plannedSeen || [];
	var fresh = buildings.some(function(building) {
		return State.plannedSeen.indexOf(building.options.type.className) < 0;
	});
	var chosen = buildings.some(function(building) {
		return building.options.type.className == State.prioritizedBuilding;
	});
	if(buildings.length < 2 || !fresh || chosen) {
		return;
	}
	buildings.forEach(function(building) {
		State.plannedSeen.push(building.options.type.className);
	});
	offer(buildings);
}

function isAsked(building) {
	return building.options.type.className == State.prioritizedBuilding;
}

function offer(buildings) {
	E.trigger('hold');
	offerChoice(G().layer(), {
		className: 'buildPlan',
		speaker: G().getText('SERA'),
		text: G().getText('BUILD_PLAN'),
		cards: buildings.map(function(building) {
			return { name: buildingName(building.options.type.className), gift: costText(building) };
		}),
		skip: G().getText('BUILD_PLAN_SKIP')
	}, function(chosen) {
		// Asking for a building twice takes it back, which is how the order is left to
		// the keeper again
		var asked = buildings.filter(isAsked)[0] || null;
		var wanted = chosen == null ? asked : buildings[chosen];
		if(wanted != null && (chosen == null || wanted != asked)) {
			E.trigger('prioritizeBuilding', [wanted]);
		}
		E.trigger('letGo');
	});
}

// Whether there is more than one building to choose from, and time to build it today
function canChoose() {
	return waiting().length > 1 && !Daily.over() && !document.body.classList.contains('night');
}

export default {
	init: function() {
		E.bind('dayBreak', function() {
			setTimeout(ask, MORNING_DELAY);
		});
	},

	// Asks which building comes first, when the keeper wants to choose
	choose: function() {
		if(canChoose()) {
			offer(waiting());
		}
	},

	canChoose: canChoose,

	buildingName: buildingName,
	costText: costText,
	comesWith: comesWith
};
