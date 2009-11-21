// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : GameEngine.cpp
//  Description : Game Engine
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "GameEngine.h"
#include "Preferences.h"
#include "CarResources.h"
#include "Car.h"
#include "Level.h"
#include "KeyboardKey.h"

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
GameEngine::GameEngine():
_running(false),
_world_display(_screen)
{
	_show_physics = false;
}

/************************************************************************/
/* Init game engine                                                     */
/************************************************************************/
void GameEngine::init()
{
	switch(g_preferences.render_target)
	{
	case OPENGL_1:
		target_GL1.set_current();
		break;

	case GDI:
		target_GDI.set_current();
		break;

	case OPENGL_2:
		target_GL2.set_current();
		break;	

	case DIRECTX_9:
		target_GDI.set_current();
		break;

	case DIRECTX_10:
		target_GDI.set_current();
		break;
	}
	_screen.manage_window(*this);
}

/************************************************************************/
/* Run game engine                                                      */
/************************************************************************/
void GameEngine::run()
{
	CarResources car_resources;
	car_resources.load_resources(_screen, "resources/cars/YellowF1.cres");
	Car car;
	car.init(_screen);
	car.set_resources(car_resources);
	car.init_physics(_physics_engine);

	// Load level
	Level level;
	level.load_level_file("resources/levels/kazu-keph.lvl", _screen, _physics_engine);

	_world_display.set_level(&level);
	_world_display.set_main_car(&car);

	_physics_engine.set_car(&car);
	_physics_engine.set_screen(&_screen);
	_physics_engine.set_level(&level);
	
	CL_Thread physics_thread;
	physics_thread.set_thread_name("PHYSICS_THREAD");
	physics_thread.start(&_physics_engine);
	

	KeyboardKey key_physics(CL_KEY_F7, false);

	_running = true;
	while (_running)
	{	
		// DRAW
		_world_display.draw();
		if(_show_physics)
		_physics_engine.draw(_screen, _world_display.get_scroll_x(), _world_display.get_scroll_y());

		CL_InputDevice keyboard = _screen.get_ic().get_keyboard();
		if(keyboard.get_keycode(CL_KEY_C))
		{
			CL_Draw::circle(_screen.get_gc(), 100, 100, 50, CL_Colorf::black);
		}
		
		// EVENTS
		car.events(_screen);
		if(key_physics.get(_screen.get_ic()))
			_show_physics = !_show_physics;

		// UPDATE
		/*_physics_engine.update(_screen);*/

		// FLIP
		_screen.display();
	}

	_physics_engine.stop();
	physics_thread.join();

	_screen.hide();
}

/************************************************************************/
/* Stop the main loop                                                   */
/************************************************************************/
void GameEngine::stop()
{
	_running = false;
}

/************************************************************************/
/* Terminate game engine                                                */
/************************************************************************/
void GameEngine::term()
{

}